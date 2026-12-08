import { useCallback } from 'react';
import { useAppBuilderStore } from '../../store';
import { getAuthHeaders, getBackendUrl } from '../../utils/backend';
import { resolveProviderParams } from '../../store/slices/pageQuery/queryStatement';

export type TelemetryParams = Record<string, string | number | boolean | undefined | null>;

/** What a telemetry provider answers: its rows and whether the limit cut them. */
export interface TelemetryAnswer {
  rows: Record<string, any>[];
  more: boolean;
}

/**
 * Calls the widget's page query (a telemetry provider) with the widget's own view parameters on top of the page's:
 * the same endpoint and checks as every page query, so the page keeps choosing the source.
 */
export const useTelemetryCall = (queryName: string | undefined) => {
  const def = useAppBuilderStore((s) => (queryName ? s.pageQueries[queryName] : undefined));
  const providerId = def?.kind === 'provider' ? String(def.providerId || '').trim() : '';
  const call = useCallback(async (own: TelemetryParams, limit?: number, signal?: AbortSignal): Promise<TelemetryAnswer> => {
    if (!queryName || !def || !providerId) throw new Error('Choose a telemetry page query.');
    const params: Record<string, string | number | boolean> = { ...resolveProviderParams(def) };
    Object.entries(own).forEach(([k, v]) => {
      if (k === 'include' || k === 'exclude') {
        const merged = mergeFilters(params[k], v);
        if (merged) params[k] = merged; else delete params[k];
      } else if (v === undefined || v === null || v === '') delete params[k];
      else params[k] = v;
    });
    const body: Record<string, unknown> = { queryName, pageId: (window as any).appBuilderPageId || undefined, params };
    if (limit) body.limit = limit;
    const resp = await fetch(`${getBackendUrl()}/api/page-providers/${encodeURIComponent(providerId)}/query`, {
      method: 'POST',
      headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body),
      signal
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      let message = text;
      try { message = JSON.parse(text)?.message || JSON.parse(text)?.error || text; } catch { /* plain text */ }
      throw new Error(message || `HTTP ${resp.status}`);
    }
    const payload = await resp.json();
    const rows = Array.isArray(payload?.rows) ? payload.rows : Array.isArray(payload?.data) ? payload.data : [];
    return { rows, more: payload?.hasMore === true };
  }, [queryName, def, providerId]);
  const pageParams = def ? resolveProviderParams(def) : {};
  return { call, ready: !!providerId, providerId, pageParams };
};

const readFilters = (v: unknown): Record<string, string[]> => {
  if (!v) return {};
  try {
    const raw = typeof v === 'string' ? JSON.parse(v) : v;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch { return {}; }
};

/** The page query's own filters stay; the widget adds filters on fields the page query leaves open. */
export const mergeFilters = (page: unknown, own: unknown): string | undefined => {
  const fixed = readFilters(page);
  const out = { ...readFilters(own), ...fixed };
  return filterParam(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, (Array.isArray(v) ? v : [v]).map(String)])));
};

/** Filters as the providers read them: a JSON object of field to values, or nothing. */
export const filterParam = (filters: Record<string, string[]>): string | undefined => {
  const kept = Object.fromEntries(Object.entries(filters).filter(([, v]) => v.length > 0));
  return Object.keys(kept).length ? JSON.stringify(kept) : undefined;
};
