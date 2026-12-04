import { getAuthHeaders, getBackendUrl } from '../utils/backend';
import {
  composeLayout as composeGeneratedLayout,
  type GeneratePlan as ComposerPlan,
} from '../generate/composeLayout';
import type { Container } from '../types';

export interface GenerateAlternative {
  choice: string;
  confidence: number;
}

export interface GenerateDecision {
  id: string;
  label: string;
  choice: string;
  /** Human-readable label for choice (v2.2, e.g. dataset name 'alerts' instead of id '1'). */
  choiceLabel?: string;
  confidence: number;
  reason?: string;
  alternatives?: GenerateAlternative[];
}

export interface GenerateQuestionOption {
  value: string;
  label: string;
}

export interface GenerateQuestion {
  id: string;
  text: string;
  options?: GenerateQuestionOption[];
}

export interface GenerateAddedItem {
  componentId: string;
  type: string;
  label: string;
  containerId: string;
}

export interface GenerateCheck {
  severity: 'error' | 'warning';
  text: string;
  values?: Record<string, string | number>;
}

export interface GenerateTimings {
  decideMs?: number;
  composeMs?: number;
  checkMs?: number;
}

export interface GeneratePlanQuery {
  name: string;
  datasetId?: string;
  kind?: string;
  sql?: string;
  [key: string]: unknown;
}

export interface GeneratePlanTile {
  id: string;
  widget: string;
  variant?: string;
  label: string;
  query?: GeneratePlanQuery;
  fields?: Record<string, unknown>;
}

export interface GeneratePlan {
  arrangement: string;
  tiles: GeneratePlanTile[];
}

export interface ProposedLayoutDocument {
  settings?: Record<string, any>;
  containers?: Container[];
  queries?: Array<Record<string, any>>;
  [key: string]: any;
}

export interface ComposeLayoutResult {
  layout: ProposedLayoutDocument;
  added: GenerateAddedItem[];
  checks: GenerateCheck[];
}

export type ComposeLayoutFn = (
  plan: GeneratePlan,
  currentLayout: ProposedLayoutDocument | null
) => ComposeLayoutResult;

export type GenerateProposalStatus = 'ready' | 'needsAnswers' | 'unsupported';

export interface GenerateProposeRequest {
  prompt: string;
  pageId?: number;
  containerId?: string;
  answers?: Record<string, string>;
}

export interface GenerateProposeResponse {
  proposalId: string;
  status: GenerateProposalStatus;
  baseVersion: number | null;
  title?: string;
  decisions: GenerateDecision[];
  questions?: GenerateQuestion[];
  /** v2 contract: deterministic plan composed in the frontend via composeLayout(plan, currentLayout). */
  plan?: GeneratePlan | null;
  /** Optional pre-composed fallback fields. */
  layout?: ProposedLayoutDocument | null;
  added?: GenerateAddedItem[];
  checks?: GenerateCheck[];
  timings?: GenerateTimings;
}

export interface GenerateAcceptRequest {
  proposalId: string;
  layout: ProposedLayoutDocument;
  name: string;
  designId?: number;
}

export interface GenerateAcceptResponse {
  pageId: number;
  version: number;
}

export class GenerateApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message?: string) {
    super(message || code);
    this.name = 'GenerateApiError';
    this.status = status;
    this.code = code;
  }
}

const KNOWN_ERROR_CODES = new Set([
  'generate.invalidPrompt',
  'generate.denied',
  'generate.unavailable',
  'generate.stale',
]);

async function parseErrorResponse(res: Response): Promise<GenerateApiError> {
  let rawCode = '';
  let rawMessage = '';
  try {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await res.json();
      rawCode = String(data?.messageKey || data?.code || data?.error || data?.message || '').trim();
      rawMessage = String(data?.message || data?.detail || '').trim();
    } else {
      rawMessage = (await res.text()).trim();
      rawCode = rawMessage;
    }
  } catch {
    // ignore body parsing error
  }

  if (KNOWN_ERROR_CODES.has(rawCode)) {
    return new GenerateApiError(res.status, rawCode, rawMessage || rawCode);
  }
  if (res.status === 400) return new GenerateApiError(400, 'generate.invalidPrompt', rawMessage);
  if (res.status === 403) return new GenerateApiError(403, 'generate.denied', rawMessage);
  if (res.status === 409) return new GenerateApiError(409, 'generate.stale', rawMessage);
  if (res.status === 503 || res.status === 404) {
    return new GenerateApiError(res.status, 'generate.unavailable', rawMessage);
  }
  return new GenerateApiError(res.status, 'generate.requestFailed', rawMessage || `HTTP ${res.status}`);
}

/**
 * Composes a backend GeneratePlan into a deterministic Capisco page layout
 * using the canonical frontend composer (`src/appbuilder/generate/composeLayout.ts`).
 */
export const fallbackComposeLayout: ComposeLayoutFn = (plan, currentLayout) => {
  const result = composeGeneratedLayout(plan as unknown as ComposerPlan, currentLayout);
  const checks: GenerateCheck[] = (result.checks ?? []).map((f) => ({
    severity: f.severity === 'error' ? 'error' : 'warning',
    text: f.text,
    values: f.values as Record<string, string | number> | undefined,
  }));
  return {
    layout: result.layout as ProposedLayoutDocument,
    added: result.added ?? [],
    checks,
  };
};

/**
 * Requests a deterministic dashboard plan proposal from a natural-language prompt.
 * Contract: POST /api/appbuilder/generate/propose (version 2 of the propose contract)
 */
export async function proposeDashboard(
  request: GenerateProposeRequest,
  signal?: AbortSignal
): Promise<GenerateProposeResponse> {
  const payload: Record<string, unknown> = { prompt: request.prompt };
  if (typeof request.pageId === 'number' && Number.isFinite(request.pageId)) {
    payload.pageId = request.pageId;
  }
  if (request.containerId) {
    payload.containerId = request.containerId;
  }
  if (request.answers && Object.keys(request.answers).length > 0) {
    payload.answers = request.answers;
  }

  const res = await fetch(`${getBackendUrl()}/api/appbuilder/generate/propose`, {
    method: 'POST',
    headers: getAuthHeaders(true),
    credentials: 'include',
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as GenerateProposeResponse;
}

/**
 * Checks whether the dashboard generator backend is configured and enabled.
 */
export async function fetchGenerateStatus(): Promise<{ enabled: boolean }> {
  try {
    const res = await fetch(`${getBackendUrl()}/api/appbuilder/generate/status`, {
      headers: getAuthHeaders(false),
      credentials: 'include',
    });
    if (!res.ok) return { enabled: false };
    const data = await res.json();
    return { enabled: Boolean(data?.enabled) };
  } catch {
    return { enabled: false };
  }
}

/**
 * Creates a new page from a composed dashboard proposal using the canonical v2.1 endpoints:
 * 1) POST /api/appbuilder/v2/design/{designId}/pages { name }
 * 2) POST /api/appbuilder/v2/pages/{pageId}/layout (body = layout JSON)
 */
export async function acceptDashboardProposal(
  request: GenerateAcceptRequest
): Promise<GenerateAcceptResponse> {
  const designId = request.designId ?? 1;
  const createRes = await fetch(
    `${getBackendUrl()}/api/appbuilder/v2/design/${designId}/pages`,
    {
      method: 'POST',
      headers: getAuthHeaders(true),
      credentials: 'include',
      body: JSON.stringify({ name: request.name }),
    }
  );
  if (!createRes.ok) {
    throw await parseErrorResponse(createRes);
  }
  const created = await createRes.json();
  const pageId = Number(created?.id ?? created?.pageId);
  if (!Number.isFinite(pageId) || pageId <= 0) {
    throw new GenerateApiError(500, 'generate.requestFailed', 'Created page ID missing');
  }

  const layoutRes = await fetch(
    `${getBackendUrl()}/api/appbuilder/v2/pages/${pageId}/layout`,
    {
      method: 'POST',
      headers: getAuthHeaders(true),
      credentials: 'include',
      body: JSON.stringify(request.layout),
    }
  );
  if (!layoutRes.ok) {
    throw await parseErrorResponse(layoutRes);
  }
  const saved = await layoutRes.json().catch(() => ({}));
  return {
    pageId,
    version: Number(saved?.minorVersion ?? saved?.version ?? 1) || 1,
  };
}
