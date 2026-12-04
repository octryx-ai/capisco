import { getAuthHeaders, getBackendUrl } from '../../../utils/backend';
import { hasUnresolvedVars, resolveAllSql } from '../../../utils/textResolve';
import { errorDetail } from '../../../chartquery/api';

/**
 * "Test" in the SQL tab: runs the draft once via POST /api/datasets/{id}/query with placeholders filled from the page.
 * The server enforces access, tenant filter, row rules and masking; nothing is saved until "Apply".
 */

export interface SqlRun {
  status: 'idle' | 'loading' | 'done' | 'error' | 'waiting';
  rows?: Array<Record<string, unknown>>;
  columns?: string[];
  ms?: number;
  error?: string;
}

export const runSqlDraft = async (
  draft: { datasetId: string; sql: string; limit?: number; timeoutMs?: number },
  signal?: AbortSignal
): Promise<SqlRun> => {
  const row = (window as any).capiscoSelectedRow;
  // a ${column} of the selected row without a selection: the page would wait as well
  if (hasUnresolvedVars(draft.sql, row)) return { status: 'waiting' };
  const pageId = (window as any).appBuilderPageId || undefined;
  const body: Record<string, unknown> = { query: resolveAllSql(draft.sql, row), queryName: '__widgetEditor', pageId };
  body.limit = draft.limit && draft.limit > 0 ? Math.min(draft.limit, 1000) : 200;
  if (draft.timeoutMs && draft.timeoutMs > 0) body.timeoutMs = draft.timeoutMs;
  const started = performance.now();
  const resp = await fetch(`${getBackendUrl()}/api/datasets/${encodeURIComponent(draft.datasetId)}/query`, {
    method: 'POST',
    headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
    signal
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    return { status: 'error', error: errorDetail(text) || `HTTP ${resp.status}` };
  }
  const payload = await resp.json();
  const rows: Array<Record<string, unknown>> = Array.isArray(payload?.rows) ? payload.rows : Array.isArray(payload?.data) ? payload.data : [];
  const columns: string[] = Array.isArray(payload?.columns) ? payload.columns.map(String) : Object.keys(rows[0] || {});
  return { status: 'done', rows, columns, ms: Number.isFinite(payload?.executionTimeMs) ? payload.executionTimeMs : Math.round(performance.now() - started) };
};
