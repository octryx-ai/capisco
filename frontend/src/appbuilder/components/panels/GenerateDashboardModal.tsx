import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Check, Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import './GenerateDashboardModal.css';
import { useFocusTrap } from '../../utils/useFocusTrap';
import {
  acceptDashboardProposal,
  ComposeLayoutFn,
  fallbackComposeLayout,
  GenerateAcceptRequest,
  GenerateAcceptResponse,
  GenerateProposeRequest,
  GenerateProposeResponse,
  ProposedLayoutDocument,
  proposeDashboard,
} from '../../services/generateDashboardService';
import { generateErrorMessage } from './generateDashboard/generateErrorMessage';
import { AcceptedResult, useDashboardProposal } from './generateDashboard/useDashboardProposal';
import { GeneratePromptComposer } from './generateDashboard/GeneratePromptComposer';
import { GenerateReviewSidebar } from './generateDashboard/GenerateReviewSidebar';
import { GenerateLayoutPreview } from './generateDashboard/GenerateLayoutPreview';

export interface GenerateDashboardModalProps {
  open: boolean;
  /** Target page id when invoked from inside the Studio; omit to create a new page. */
  pageId?: number;
  /** Optional target section id inside the Studio. */
  containerId?: string;
  /** Current Studio draft layout (passed into composeLayout for existing pages). */
  currentLayout?: ProposedLayoutDocument | null;
  /** Current Studio draft version number to detect stale baseVersion before applying. */
  currentBaseVersion?: number | null;
  onClose: () => void;
  /** Called on Apply: an existing page gets the composed layout for the Studio, a new page the server accept result. */
  onAccepted: (result: AcceptedResult, proposal: GenerateProposeResponse) => void | Promise<void>;
  /** Optional dependency injection for composer & API (v2). */
  composeFn?: ComposeLayoutFn;
  proposeFn?: (req: GenerateProposeRequest, signal?: AbortSignal) => Promise<GenerateProposeResponse>;
  acceptFn?: (req: GenerateAcceptRequest) => Promise<GenerateAcceptResponse>;
}

/**
 * Text-to-Dashboard Studio modal (contract v2): propose returns decisions with confidence, questions and a plan.
 * The plan is composed into a read-only preview; Apply hands it to the Studio or creates a new page via accept.
 */
export const GenerateDashboardModal: React.FC<GenerateDashboardModalProps> = ({
  open,
  pageId,
  containerId,
  currentLayout = null,
  currentBaseVersion = null,
  onClose,
  onAccepted,
  composeFn = fallbackComposeLayout,
  proposeFn = proposeDashboard,
  acceptFn = acceptDashboardProposal,
}) => {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const {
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
  } = useDashboardProposal({
    pageId,
    containerId,
    currentLayout,
    currentBaseVersion,
    onClose,
    onAccepted,
    composeFn,
    proposeFn,
    acceptFn,
  });

  useFocusTrap(dialogRef, open);

  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => textareaRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey);
      abortPending();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="ab-gen-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="ab-gen-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ab-gen-dialog-title"
        tabIndex={-1}
      >
        <header className="ab-gen-header">
          <div className="ab-gen-title-wrap">
            <span className="ab-gen-icon" aria-hidden="true">
              <Sparkles size={15} />
            </span>
            <div>
              <h2 id="ab-gen-dialog-title" className="ab-gen-title">
                {pageId
                  ? t('generate.titleStudio', { defaultValue: 'Describe a dashboard' })
                  : t('generate.titleNewPage', { defaultValue: 'New page from description' })}
              </h2>
              <p className="ab-gen-subtitle">
                {t('generate.subtitle', {
                  defaultValue: 'Describe the metrics and views you need. Review every decision before applying.',
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="ab-gen-close"
            onClick={onClose}
            aria-label={t('common.close', { defaultValue: 'Close' })}
          >
            <X size={16} />
          </button>
        </header>

        <GeneratePromptComposer
          textareaRef={textareaRef}
          prompt={prompt}
          proposing={proposing}
          hasProposal={Boolean(proposal)}
          onPromptChange={setPrompt}
          onPickExample={(ex) => {
            setPrompt(ex);
            setAnswers({});
          }}
          onPropose={() => void handlePropose()}
        />

        {/* Error / Stale Banner */}
        {errorCode && (
          <div
            className="ab-gen-banner"
            data-tone={errorCode === 'generate.stale' ? 'warn' : 'danger'}
            role="alert"
          >
            <span className="ab-gen-banner-msg">
              <AlertTriangle size={14} />
              <span>{generateErrorMessage(errorCode, errorDetail, t)}</span>
            </span>
            {errorCode === 'generate.stale' && (
              <button
                type="button"
                className="ab-gen-btn"
                disabled={proposing}
                onClick={() => void handlePropose()}
              >
                <RefreshCw size={12} />
                <span>{t('generate.repropose', { defaultValue: 'Propose again' })}</span>
              </button>
            )}
          </div>
        )}

        <div className="ab-gen-body">
          <GenerateReviewSidebar
            proposal={proposal}
            answers={answers}
            checks={checks}
            proposing={proposing}
            onSelectAnswer={handleSelectAnswer}
            onPickAlternative={(decisionId, choice) => {
              const next = { ...answers, [decisionId]: choice };
              setAnswers(next);
              void handlePropose(next);
            }}
            onPropose={() => void handlePropose()}
          />
          <GenerateLayoutPreview proposal={proposal} composed={composed} hasBlockingErrors={hasBlockingErrors} />
        </div>

        <footer className="ab-gen-footer">
          <span className="ab-gen-footer-note">
            {hasBlockingErrors
              ? t('generate.applyBlocked', {
                  defaultValue: 'Resolve the layout check errors before applying.',
                })
              : t('generate.applyHint', {
                  defaultValue: 'Applying stores a new draft revision — existing versions stay in history.',
                })}
          </span>
          <div className="ab-gen-footer-actions">
            <button type="button" className="ab-gen-btn" onClick={onClose}>
              {t('generate.discard', { defaultValue: 'Discard' })}
            </button>
            <button
              type="button"
              className="ab-gen-btn ab-gen-btn-primary"
              disabled={!canApply}
              onClick={() => void handleApply()}
            >
              {accepting ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
              <span>{t('generate.apply', { defaultValue: 'Apply' })}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
};

export default GenerateDashboardModal;
