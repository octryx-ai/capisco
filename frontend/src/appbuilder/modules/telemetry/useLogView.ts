import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { filterParam, useTelemetryCall } from './telemetryApi';
import { groupFacets, histogramBars, toggleFilter, type Facet, type HistogramBar } from './logModel';
import type { LogRow } from './LogLine';

export interface LogViewOptions {
  queryName?: string;
  facetFields: string[];
  defaultRange: string;
  limit: number;
  liveSeconds: number;
  initialQuery?: string;
  initialTraceId?: string;
  initialFilters?: Record<string, string[]>;
}

const RELATIVE = /^-(\d+)([smhd])$/;
const UNIT: Record<string, number> = { s: 1000, m: 60000, h: 3600000, d: 86400000 };

/** The window a range stands for right now: a relative key (-1h) or an explicit pair of epoch ms. */
export const windowOf = (range: string | { from: number; to: number }, now = Date.now()) => {
  if (typeof range !== 'string') return range;
  const m = RELATIVE.exec(range);
  return { from: now - (m ? Number(m[1]) * UNIT[m[2]] : 3600000), to: now };
};

/** State and loading of a log view: lines, facets and volume for the same search, live polling with pause. */
export const useLogView = (o: LogViewOptions) => {
  const { call, ready } = useTelemetryCall(o.queryName);
  const [range, setRange] = useState<string | { from: number; to: number }>(o.defaultRange || '-1h');
  const [search, setSearch] = useState(o.initialQuery || '');
  const [include, setInclude] = useState<Record<string, string[]>>(o.initialFilters || {});
  const [exclude, setExclude] = useState<Record<string, string[]>>({});
  const [traceId, setTraceId] = useState(o.initialTraceId || '');
  const [live, setLive] = useState(false);
  const [lines, setLines] = useState<LogRow[]>([]);
  const [more, setMore] = useState(false);
  const [facets, setFacets] = useState<Facet[]>([]);
  const [bars, setBars] = useState<HistogramBar[]>([]);
  const [win, setWin] = useState(() => windowOf(o.defaultRange || '-1h'));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const fieldsKey = o.facetFields.join(',');

  const base = useMemo(() => ({
    q: search.trim() || undefined,
    include: filterParam(include),
    exclude: filterParam(exclude),
    traceId: traceId || undefined
  }), [search, include, exclude, traceId]);

  const load = useCallback(async () => {
    if (!ready) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const w = windowOf(range);
    const params = { ...base, from: String(w.from), to: String(w.to) };
    setLoading(true);
    setError(null);
    try {
      const [l, f, h] = await Promise.all([
        call({ ...params, view: 'lines' }, o.limit, controller.signal),
        fieldsKey ? call({ ...params, view: 'facets', fields: fieldsKey, top: 8 }, 500, controller.signal) : Promise.resolve({ rows: [], more: false }),
        call({ ...params, view: 'histogram' }, 5000, controller.signal)
      ]);
      if (controller.signal.aborted) return;
      setWin(w);
      setLines(l.rows as LogRow[]);
      setMore(l.more);
      setFacets(groupFacets(f.rows, o.facetFields));
      setBars(histogramBars(h.rows));
    } catch (e: any) {
      if (!controller.signal.aborted) setError(e?.message || String(e));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [ready, range, base, call, o.limit, fieldsKey]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => abort.current?.abort(), []);

  // Live: only relative ranges move with the clock; new lines arrive by reloading the same search.
  useEffect(() => {
    if (!live || typeof range !== 'string') return;
    const timer = window.setInterval(() => { void load(); }, Math.max(2, o.liveSeconds) * 1000);
    return () => window.clearInterval(timer);
  }, [live, range, load, o.liveSeconds]);

  const context = useCallback(async (row: LogRow) => {
    const answer = await call({ view: 'context', at: String(Date.parse(row.time)), service: row.service, before: 15, after: 15 }, 40);
    return answer.rows as LogRow[];
  }, [call]);

  return {
    ready, range, setRange, search, setSearch, include, exclude, traceId, setTraceId, live, setLive,
    lines, more, facets, bars, win, loading, error, reload: load, context,
    stepMs: bars.length > 1 ? bars[1].start - bars[0].start : 60000,
    filter: (field: string, value: string, out: boolean) => {
      if (out) {
        setExclude((x) => toggleFilter(x, field, value));
        setInclude((x) => ({ ...x, [field]: (x[field] || []).filter((v) => v !== value) }));
      } else {
        setInclude((x) => toggleFilter(x, field, value));
        setExclude((x) => ({ ...x, [field]: (x[field] || []).filter((v) => v !== value) }));
      }
    },
    clearFilters: () => { setInclude({}); setExclude({}); setTraceId(''); }
  };
};
