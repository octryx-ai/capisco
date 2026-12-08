import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { filterParam, useTelemetryCall } from './telemetryApi';
import { groupFacets, histogramBars, type Facet, type HistogramBar, type LogRow } from './logModel';
import { parseQuery, toggleToken } from './queryLanguage';
import { stepFor, stepMillis } from './seriesModel';
import { useTimeWindow, type Window } from './useTimeWindow';

export { windowOf } from './useTimeWindow';

export interface LogViewOptions {
  queryName?: string;
  facetFields: string[];
  defaultRange: string;
  limit: number;
  liveSeconds: number;
  initialQuery?: string;
  initialTraceId?: string;
  initialFilters?: Record<string, string[]>;
  width: number;
}

/** The query a view starts with: its configured filters as tokens, then its search text. */
export const startQuery = (o: Pick<LogViewOptions, 'initialQuery' | 'initialTraceId' | 'initialFilters'>): string => {
  let q = '';
  Object.entries(o.initialFilters || {}).forEach(([f, values]) => values.forEach((v) => { q = toggleToken(q, f, v); }));
  if (o.initialTraceId) q = `${q} trace:${o.initialTraceId}`.trim();
  return `${q} ${o.initialQuery || ''}`.trim();
};

/** State and loading of a log view: one query text, lines, facets and volume for it, following the page's time range. */
export const useLogView = (o: LogViewOptions) => {
  const { call, ready } = useTelemetryCall(o.queryName);
  const tw = useTimeWindow(o.defaultRange || '-1h', o.liveSeconds);
  const [query, setQuery] = useState(() => startQuery(o));
  // the configured start (filters, search, trace from page parameters) changed: start from it again
  const start = startQuery(o);
  const lastStart = useRef(start);
  useEffect(() => {
    if (start === lastStart.current) return;
    lastStart.current = start;
    setQuery(start);
  }, [start]);
  const [lines, setLines] = useState<LogRow[]>([]);
  const [more, setMore] = useState(false);
  const [facets, setFacets] = useState<Facet[]>([]);
  const [bars, setBars] = useState<HistogramBar[]>([]);
  const [win, setWin] = useState<Window>(() => tw.now());
  const [stepMs, setStepMs] = useState(60000);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const fieldsKey = o.facetFields.join(',');
  const parsed = useMemo(() => parseQuery(query), [query]);
  const width = Math.round(o.width / 100) * 100;

  const load = useCallback(async () => {
    if (!ready) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const w = tw.now();
    const step = stepFor(w.from, w.to, width || 800, 7);
    const params = {
      from: String(w.from), to: String(w.to), q: parsed.text || undefined, traceId: parsed.traceId,
      include: filterParam({ ...tw.filters, ...parsed.include }), exclude: filterParam(parsed.exclude)
    };
    setLoading(true);
    try {
      const [l, f, h] = await Promise.all([
        call({ ...params, view: 'lines' }, o.limit, controller.signal),
        fieldsKey ? call({ ...params, view: 'facets', fields: fieldsKey, top: 10 }, 500, controller.signal) : Promise.resolve({ rows: [], more: false }),
        call({ ...params, view: 'histogram', step }, 5000, controller.signal)
      ]);
      if (controller.signal.aborted) return;
      setWin(w);
      setStepMs(stepMillis(step));
      setLines(l.rows as LogRow[]);
      setMore(l.more);
      setFacets(groupFacets(f.rows, o.facetFields));
      setBars(histogramBars(h.rows));
      setError(null);
    } catch (e: any) {
      if (!controller.signal.aborted) setError(e?.message || String(e));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [ready, tw.key, parsed, call, o.limit, fieldsKey, width]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!tw.liveMs) return undefined;
    const timer = window.setInterval(() => { if (document.visibilityState !== 'hidden') void load(); }, tw.liveMs);
    return () => window.clearInterval(timer);
  }, [tw.liveMs, load]);

  const context = useCallback(async (row: LogRow) => {
    const answer = await call({ view: 'context', at: String(Date.parse(row.time)), service: row.service, before: 15, after: 15 }, 40);
    return answer.rows as LogRow[];
  }, [call]);

  return {
    ready, tw, query, setQuery, parsed, lines, more, facets, bars, win, stepMs, loading, error, reload: load, context,
    toggle: (field: string, value: string, exclude = false) => setQuery((q) => toggleToken(q, field, value, exclude))
  };
};

