import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ComposeLayoutFn,
  ComposeLayoutResult,
  GenerateAcceptRequest,
  GenerateAcceptResponse,
  GenerateApiError,
  GenerateCheck,
  GenerateProposeRequest,
  GenerateProposeResponse,
  ProposedLayoutDocument,
} from '../../../services/generateDashboardService';
import { MAX_PROMPT_LENGTH } from './generateDashboardConstants';

export type AcceptedResult = { pageId?: number; version?: number; layout: ProposedLayoutDocument; title?: string };

interface DashboardProposalOptions {
  pageId?: number;
  containerId?: string;
  currentLayout: ProposedLayoutDocument | null;
  currentBaseVersion: number | null;
  onClose: () => void;
  onAccepted: (result: AcceptedResult, proposal: GenerateProposeResponse) => void | Promise<void>;
  composeFn: ComposeLayoutFn;
  proposeFn: (req: GenerateProposeRequest, signal?: AbortSignal) => Promise<GenerateProposeResponse>;
  acceptFn: (req: GenerateAcceptRequest) => Promise<GenerateAcceptResponse>;
}

/**
 * State and actions of the Text-to-Dashboard dialog: propose (abortable), compose the plan and apply.
 * Apply hands the composed layout to the Studio for existing pages and calls accept for new pages.
 */
export const useDashboardProposal = ({
  pageId,
  containerId,
  currentLayout,
  currentBaseVersion,
  onClose,
  onAccepted,
  composeFn,
  proposeFn,
  acceptFn,
}: DashboardProposalOptions) => {
  const abortRef = useRef<AbortController | null>(null);

  const [prompt, setPrompt] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [proposal, setProposal] = useState<GenerateProposeResponse | null>(null);
  const [proposing, setProposing] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  const reportError = (err: any) => {
    if (err instanceof GenerateApiError) {
      setErrorCode(err.code);
      setErrorDetail(err.message);
    } else {
      setErrorCode('generate.requestFailed');
      setErrorDetail(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePropose = useCallback(
    async (overrideAnswers?: Record<string, string>, overridePrompt?: string) => {
      const text = (overridePrompt ?? prompt).trim();
      if (!text || text.length > MAX_PROMPT_LENGTH) {
        setErrorCode('generate.invalidPrompt');
        setErrorDetail(null);
        return;
      }
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setProposing(true);
      setErrorCode(null);
      setErrorDetail(null);
      try {
        const usedAnswers = overrideAnswers ?? answers;
        const result = await proposeFn(
          {
            prompt: text,
            pageId,
            containerId,
            answers: Object.keys(usedAnswers).length > 0 ? usedAnswers : undefined,
          },
          controller.signal
        );
        if (abortRef.current !== controller) return;
        setProposal(result);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        reportError(err);
      } finally {
        if (abortRef.current === controller) {
          setProposing(false);
        }
      }
    },
    [prompt, answers, pageId, containerId, proposeFn]
  );

  const handleSelectAnswer = (questionId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  // Compose v2 plan -> { layout, added, checks } deterministically (or reuse pre-composed layout)
  const composed: ComposeLayoutResult | null = useMemo(() => {
    if (!proposal || proposal.status === 'unsupported') return null;
    if (proposal.plan) {
      return composeFn(proposal.plan, pageId ? currentLayout : null);
    }
    if (proposal.layout) {
      return {
        layout: proposal.layout,
        added: proposal.added ?? [],
        checks: proposal.checks ?? [],
      };
    }
    return null;
  }, [proposal, composeFn, pageId, currentLayout]);

  const handleApply = async () => {
    if (!proposal || !proposal.proposalId || !composed?.layout) return;
    setAccepting(true);
    setErrorCode(null);
    setErrorDetail(null);
    try {
      if (typeof pageId === 'number' && Number.isFinite(pageId)) {
        // Existing page (v2): detect stale baseVersion before handing layout to Studio save flow
        if (
          proposal.baseVersion !== null &&
          currentBaseVersion !== null &&
          proposal.baseVersion !== currentBaseVersion
        ) {
          setErrorCode('generate.stale');
          setErrorDetail(null);
          return;
        }
        await onAccepted(
          { pageId, layout: composed.layout, title: proposal.title },
          proposal
        );
        onClose();
      } else {
        // New page (v2): POST /api/appbuilder/generate/accept with proposalId, layout and name.
        const name = (proposal.title || prompt.trim().slice(0, 60) || 'Generated dashboard').trim();
        const res = await acceptFn({
          proposalId: proposal.proposalId,
          layout: composed.layout,
          name,
        });
        await onAccepted({ pageId: res.pageId, version: res.version, layout: composed.layout, title: name }, proposal);
        onClose();
      }
    } catch (err: any) {
      reportError(err);
    } finally {
      setAccepting(false);
    }
  };

  const checks: GenerateCheck[] = useMemo(
    () => composed?.checks ?? proposal?.checks ?? [],
    [composed, proposal]
  );
  const hasBlockingErrors = useMemo(
    () => checks.some((c) => c.severity === 'error'),
    [checks]
  );
  const canApply = Boolean(
    proposal &&
      proposal.proposalId &&
      proposal.status !== 'unsupported' &&
      composed?.layout &&
      !hasBlockingErrors &&
      !proposing &&
      !accepting &&
      errorCode !== 'generate.stale'
  );

  /** Aborts a running propose request (used when the dialog closes). */
  const abortPending = () => abortRef.current?.abort();

  return {
    prompt,
    setPrompt,
    answers,
    setAnswers,
    proposal,
    proposing,
    accepting,
    errorCode,
    errorDetail,
    composed,
    checks,
    hasBlockingErrors,
    canApply,
    handlePropose,
    handleSelectAnswer,
    handleApply,
    abortPending,
  };
};
