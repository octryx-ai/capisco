import { getBackendUrl, getAuthHeaders } from '../../../utils/backend';
import { translate } from '../../../utils/translate';
import { debugLog } from '../../../utils/debugLog';
import { datasetFetch } from '../../../utils/registeredQuery';
import { isTruncated, tileLimit } from '../../../utils/rowLimit';
import { chartValuesOf } from '../../../chartquery/chartQueryBindings';
import { fetchChartQuery } from '../../../chartquery/api';
import type { ChartColumn } from '../../../chartquery/types';
import type { AppBuilderStore } from '../../types';
import type { QueryState } from '../globalStateSlice';
import type { PageQueryDef } from './pageQueryDef';
import { querySlot } from './queryConcurrency';
import { formatQueryError } from './queryErrorMessages';
import { cache, controllers, inFlight, inFlightSql } from './queryRequestRegistry';

export interface PageQueryRequest {
  name: string;
  def: PageQueryDef;
  /** The resolved statement (for providers the JSON signature carrying the params). */
  sql: string;
  selectedRow: Record<string, unknown> | undefined;
  controller: AbortController;
  parallelLimit: number;
  /** performance.now() when the run was asked for; the duration counts from there. */
  startedAt: number;
  get: () => AppBuilderStore;
  publish: (name: string, state: QueryState) => void;
}

/**
 * Waits for a request slot, sends the query and publishes rows or the error.
 * A run superseded by a newer one returns the last known data instead of publishing.
 */
export const sendPageQuery = async ({ name, def, sql, selectedRow, controller, parallelLimit, startedAt, get, publish }: PageQueryRequest): Promise<any[]> => {
  const isProvider = def.kind === 'provider';
  const isChart = def.kind === 'chart';
  let releaseSlot: (() => void) | undefined;
  let queueMs = 0;
  try {
    const waitingAt = performance.now();
    const slot = querySlot(controller.signal, parallelLimit);
    releaseSlot = typeof slot === 'function' ? slot : await slot;
    queueMs = Math.round(performance.now() - waitingAt);
    if (controller.signal.aborted || controllers.get(name) !== controller) return get().getQueryState?.(name)?.data || [];
    publish(name, {
      data: get().getQueryState?.(name)?.data || [],
      isLoading: true,
      error: null,
      lastRun: get().getQueryState?.(name)?.lastRun || null,
      phase: 'running',
      queueMs,
      ...(isChart && get().getQueryState?.(name)?.chart ? { chart: get().getQueryState?.(name)?.chart } : {})
    });
    const pageId = (window as any).appBuilderPageId || undefined;
    const body: Record<string, any> = isProvider
      ? { queryName: name, pageId, params: (JSON.parse(sql) as [string, string, Record<string, unknown>])[2] }
      : { query: sql, queryName: name, pageId };
    // A chart query limits itself (chart.rowLimit); the tile limit does not apply to an aggregated answer.
    const limit = isChart ? null : tileLimit(def.limit);
    if (limit !== null) body.limit = limit;
    if (!isProvider && Number.isInteger(def.timeoutMs) && def.timeoutMs! > 0) body.timeoutMs = def.timeoutMs;
    const url = isProvider
      ? `${getBackendUrl()}/api/page-providers/${encodeURIComponent(String(def.providerId).trim())}/query`
      : `${getBackendUrl()}/api/datasets/${def.datasetId}/query`;

    const resp = isChart
      ? await fetchChartQuery(def, chartValuesOf(def, selectedRow), controller.signal)
      : await datasetFetch(url, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(body),
          signal: controller.signal
        });

    if (controller.signal.aborted || controllers.get(name) !== controller) return get().getQueryState?.(name)?.data || [];
    if (!resp.ok) {
      // The response text carries the database's message, which helps the user more than a bare "HTTP 500".
      const body = await resp.text().catch(() => '');
      throw new Error(formatQueryError(name, resp.status, body, isProvider, isChart));
    }

    const payload = await resp.json();
    if (controller.signal.aborted || controllers.get(name) !== controller) return get().getQueryState?.(name)?.data || [];
    const rows = Array.isArray(payload?.rows) ? payload.rows : Array.isArray(payload?.data) ? payload.data : [];

    cache.set(name, { sql, at: Date.now() });
    const __duration = Math.round(performance.now() - startedAt);
    publish(name, {
      data: rows,
      isLoading: false,
      error: null,
      lastRun: new Date().toISOString(),
      // Query monitor metrics
      durationMs: __duration,
      queueMs,
      phase: 'complete',
      traceId: resp.headers?.get?.('X-Trace-Id') || undefined,
      rowCount: rows.length,
      runCount: ((get().getQueryState?.(name) as any)?.runCount ?? 0) + 1,
      // Pass completeness on (hasMore): without it widgets present the loaded count as the result and filter silently over a subset.
      truncated: isChart
        ? payload?.truncated === true
        : isTruncated({
            hasMore: typeof payload?.hasMore === 'boolean' ? payload.hasMore : undefined,
            rows: rows.length,
            limit: limit ?? null
          }),
      limit: limit ?? null,
      // A chart answer says what each column is (x, group, metric, compare, band ...) and the resolved range.
      ...(isChart
        ? {
            chart: {
              columns: Array.isArray(payload?.columns) ? (payload.columns as ChartColumn[]) : [],
              range: payload?.range ?? null,
              executionTimeMs: Number(payload?.executionTimeMs) || 0,
              ...(payload?.crossFilter ? { crossFilter: payload.crossFilter } : {})
            }
          }
        : {})
    });
    debugLog('info', 'query', name, translate('editor.rowCount', '{{n}} rows', { n: rows.length }), __duration);
    return rows;
  } catch (error: any) {
    if (error?.name === 'AbortError' || controller.signal.aborted || controllers.get(name) !== controller) {
      // Cancelled by a newer run: not an error state; return the last known data so consumers are not blanked.
      const known = get().getQueryState?.(name)?.data;
      return Array.isArray(known) ? known : [];
    }
    const raw = error instanceof Error ? error.message : String(error);
    // A network error from fetch ("Failed to fetch") tells the user nothing
    const message = /failed to fetch|networkerror/i.test(raw)
      ? translate('pageQuery.backendUnreachable', 'Query "{{name}}": the backend is unreachable.', { name })
      : raw;
    const __duration = Math.round(performance.now() - startedAt);
    publish(name, {
      data: [],
      isLoading: false,
      error: message,
      lastRun: new Date().toISOString(),
      durationMs: __duration,
      queueMs,
      phase: 'error',
      rowCount: 0,
      runCount: ((get().getQueryState?.(name) as any)?.runCount ?? 0) + 1
    });
    debugLog('error', 'query', name, message, __duration);
    console.error(`[PageQuery] ${message}`);
    return [];
  } finally {
    releaseSlot?.();
    if (controllers.get(name) === controller) {
      controllers.delete(name);
      inFlight.delete(name);
      inFlightSql.delete(name);
    }
  }
};
