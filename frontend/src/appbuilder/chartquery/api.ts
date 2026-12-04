import { getAuthHeaders, getBackendUrl } from '../utils/backend';
import { registeredMode } from '../utils/registeredQuery';
import type { ChartExplain, ChartPoint, ChartResult, ChartSpec, DatasetFields } from './types';

/**
 * The chart endpoints: the viewer names the published query and sends the page values, never the description. Editor
 * and builder run the draft description ad hoc through /chart/preview (ADMIN, or EDIT on the page).
 */

const BASE = '/api/appbuilder/v2';

const post = (path: string, body: unknown, signal?: AbortSignal): Promise<Response> =>
  fetch(`${getBackendUrl()}${BASE}${path}`, {
    method: 'POST',
    headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
    signal
  });

const pageId = (): number | undefined => {
  const id = Number((window as any).appBuilderPageId);
  return Number.isFinite(id) ? id : undefined;
};

export interface ChartQueryRef {
  name: string;
  datasetId: string | number;
  chart?: ChartSpec;
}

/** Run a page's chart query: registered in the viewer, as preview of the draft in the editor. */
export const fetchChartQuery = (def: ChartQueryRef, values: Record<string, unknown>, signal?: AbortSignal): Promise<Response> =>
  registeredMode()
    ? post(`/pages/${pageId()}/chart`, { query: def.name, values }, signal)
    : post('/chart/preview', { datasetId: Number(def.datasetId), chart: def.chart, values, pageId: pageId() }, signal);

/** The rows behind one point of a page's chart query. */
export const fetchChartDrill = (def: ChartQueryRef, values: Record<string, unknown>, point: ChartPoint, limit?: number,
  signal?: AbortSignal): Promise<Response> =>
  registeredMode()
    ? post(`/pages/${pageId()}/chart/drill`, { query: def.name, values, point, limit }, signal)
    : post('/chart/preview/drill', { datasetId: Number(def.datasetId), chart: def.chart, values, pageId: pageId(), point, limit }, signal);

export interface PreviewBody {
  datasetId: number;
  chart: ChartSpec;
  values: Record<string, unknown>;
  pageId?: number;
  point?: ChartPoint;
  limit?: number;
}

/** The readable part of an error answer ({error} / {message} JSON or text), at most 400 characters. */
export const errorDetail = (body: string): string | null => {
  const raw = String(body || '').trim();
  if (!raw) return null;
  let detail = raw;
  if (raw.startsWith('{')) {
    try { const parsed = JSON.parse(raw); detail = String(parsed?.error || parsed?.message || parsed?.detail || '').trim(); } catch { /* text */ }
  }
  if (!detail || /^<!doctype|^<html/i.test(detail)) return null;
  const collapsed = detail.replace(/\s+/g, ' ');
  return collapsed.length > 400 ? `${collapsed.slice(0, 400)}…` : collapsed;
};

const readJson = async <T>(resp: Response): Promise<T> => {
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    const error = new Error(errorDetail(text) || `HTTP ${resp.status}`) as Error & { status?: number };
    error.status = resp.status;
    throw error;
  }
  return resp.json() as Promise<T>;
};

export const previewChart = (body: PreviewBody, signal?: AbortSignal): Promise<ChartResult> =>
  post('/chart/preview', body, signal).then(r => readJson<ChartResult>(r));

export const previewDrill = (body: PreviewBody, signal?: AbortSignal): Promise<{ columns?: unknown[]; rows?: Array<Record<string, unknown>> }> =>
  post('/chart/preview/drill', body, signal).then(r => readJson(r));

export const explainChart = (body: PreviewBody, signal?: AbortSignal): Promise<ChartExplain> =>
  post('/chart/explain', body, signal).then(r => readJson<ChartExplain>(r));

export const fetchDatasetFields = (datasetId: string | number, page?: number, signal?: AbortSignal): Promise<DatasetFields> =>
  fetch(`${getBackendUrl()}${BASE}/chart/datasets/${encodeURIComponent(String(datasetId))}/fields${page !== undefined ? `?pageId=${page}` : ''}`, {
    headers: getAuthHeaders(false),
    credentials: 'include',
    signal
  }).then(r => readJson<DatasetFields>(r));

export const currentPageId = pageId;
