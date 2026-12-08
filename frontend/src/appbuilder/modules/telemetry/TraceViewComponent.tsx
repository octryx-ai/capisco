import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';
import { parseNodeActions } from '../graph/graphNodeActions';
import { resolveI18n, substituteVars } from '../../utils/textResolve';
import { useVizTheme } from '../../viz';
import { filterParam, useTelemetryCall } from './telemetryApi';
import { logTime } from './logModel';
import { durationText, type SpanRow } from './traceModel';
import { parseQuery } from './queryLanguage';
import { colorOf } from './seriesModel';
import { useTimeWindow, type Window } from './useTimeWindow';
import { PanelHead } from './PanelHead';
import { QueryBar } from './QueryBar';
import { TraceScatter, type TraceRow } from './TraceScatter';
import { TraceDetail } from './TraceDetail';
import './telemetry.css';

const FIELDS = ['service', 'name', 'status', 'kind', 'duration', 'attr.', 'resource.'];

/**
 * Traces of a telemetry source: a search line, durations over time as points, the list with duration bars and one trace
 * as a waterfall with its logs in a side window. With a fixed trace (a page parameter) it shows just that trace.
 */
export const TraceViewComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const theme = useVizTheme();
  const { call, ready } = useTelemetryCall(p.queryName);
  const tw = useTimeWindow(String(p.defaultRange || '-1h'));
  const fixed = substituteVars(String(p.traceId || ''), null).trim();
  const actions = useMemo(() => parseNodeActions(p.spanActions), [p.spanActions]);
  const [query, setQuery] = useState(String(p.initialSearch || ''));
  const [traces, setTraces] = useState<TraceRow[]>([]);
  const [more, setMore] = useState(false);
  const [win, setWin] = useState<Window>(() => tw.now());
  const [chosen, setChosen] = useState<TraceRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const parsed = useMemo(() => parseQuery(query), [query]);

  const load = useCallback(async () => {
    if (!ready || fixed) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const w = tw.now();
    setLoading(true);
    try {
      const answer = await call({ view: 'list', from: String(w.from), to: String(w.to), q: parsed.text || undefined,
        include: filterParam({ ...tw.filters, ...parsed.include }), exclude: filterParam(parsed.exclude),
        minDurationMs: parsed.minDurationMs !== undefined ? Math.floor(parsed.minDurationMs) : undefined }, Math.min(2000, Number(p.limit) || 300), controller.signal);
      if (controller.signal.aborted) return;
      setTraces(answer.rows as TraceRow[]);
      setMore(answer.more);
      setWin(w);
      setError(null);
    } catch (e: any) {
      if (!controller.signal.aborted) setError(e?.message || String(e));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [ready, fixed, tw.key, parsed, call, p.limit]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!tw.liveMs || fixed) return undefined;
    const timer = window.setInterval(() => { if (document.visibilityState !== 'hidden') void load(); }, tw.liveMs);
    return () => window.clearInterval(timer);
  }, [tw.liveMs, load, fixed]);

  const valuesOf = useCallback((field: string) => {
    const counts = new Map<string, number>();
    traces.forEach((r) => { const v = String((r as any)[field] ?? ''); if (v) counts.set(v, (counts.get(v) || 0) + 1); });
    if (field === 'status') return [{ value: 'Error' }, { value: 'Ok' }, { value: 'Unset' }];
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count }));
  }, [traces]);

  if (!ready) {
    return editMode ? <p className="apb-tel-status" style={{ padding: 8 }}>
      {t('widget.telemetry.chooseTraces', { defaultValue: 'Choose a page query of the provider telemetry.traces.' })}</p> : null;
  }
  const title = component.content ? resolveI18n(String(component.content)) : '';
  const logHref = (traceId: string) => (s: SpanRow) => (p.logLink ? String(p.logLink).replace('{trace_id}', encodeURIComponent(traceId))
    .replace('{span_id}', encodeURIComponent(s.span_id)) : null);
  if (fixed) {
    return (
      <section className="apb-tel apb-tel-panel" aria-label={title || t('widget.telemetry.trace', { defaultValue: 'Trace' })}>
        {title && <h3 className="apb-tel-title">{title}</h3>}
        <TraceDetail id={component.id} traceId={fixed} call={call} logQueryName={p.logQueryName || undefined}
          logHref={logHref(fixed)} actions={editMode ? [] : actions} />
      </section>
    );
  }
  const longest = Math.max(1, ...traces.map((r) => Number(r.duration_ms) || 0));
  const errors = traces.filter((r) => Number(r.errors) > 0).length;
  return (
    <section className="apb-tel apb-tel-panel apb-tel-traces" aria-label={title || t('widget.telemetry.traces', { defaultValue: 'Traces' })}>
      <PanelHead title={title} tw={tw} loading={loading} onReload={load} />
      <QueryBar value={query} onSubmit={(q) => { setChosen(null); setQuery(q); }} fields={FIELDS} valuesOf={valuesOf}
        placeholder={t('widget.telemetry.tracePlaceholder', { defaultValue: 'service:checkout status:Error duration>500ms' })} />
      {error && <div className="apb-tel-error" role="alert">{error}</div>}
      <TraceScatter rows={traces} from={win.from} to={win.to} selected={chosen?.trace_id} onPick={(id) => setChosen(traces.find((r) => r.trace_id === id) || null)}
        onZoom={editMode ? undefined : tw.zoom} label={t('widget.telemetry.scatter', { defaultValue: 'Trace durations over time; errors in red' })} />
      <div className="apb-tel-status" aria-live="polite">
        {t('widget.telemetry.traceCount', { defaultValue: '{{count}} traces', count: traces.length })}
        {errors ? ` · ${t('widget.telemetry.withErrors', { defaultValue: '{{count}} with errors', count: errors })}` : ''}
        {more ? ` · ${t('widget.telemetry.more', { defaultValue: 'more match: narrow the search' })}` : ''}
      </div>
      <div className="apb-tel-main">
        <div className="apb-tel-rows">
          <table className="apb-tel-table">
            <thead><tr>
              <th>{t('widget.telemetry.start', { defaultValue: 'Start' })}</th>
              <th>{t('widget.telemetry.operation', { defaultValue: 'Operation' })}</th>
              <th style={{ width: '32%' }}>{t('widget.telemetry.duration', { defaultValue: 'Duration' })}</th>
              <th className="num">{t('widget.telemetry.spans', { defaultValue: 'Spans' })}</th>
              <th className="num">{t('widget.telemetry.errors', { defaultValue: 'Errors' })}</th>
            </tr></thead>
            <tbody>
              {traces.map((r) => (
                <tr key={r.trace_id} className={`is-clickable${chosen?.trace_id === r.trace_id ? ' is-selected' : ''}`} tabIndex={0}
                  aria-selected={chosen?.trace_id === r.trace_id} onClick={() => setChosen(chosen?.trace_id === r.trace_id ? null : r)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setChosen(r); } }}>
                  <td className="apb-tel-time">{logTime(r.time)}</td>
                  <td><span className="apb-tel-svc-chip"><i style={{ background: colorOf(r.service, theme.categorical) }} />{r.service}</span> {r.name}</td>
                  <td><span className="apb-tel-dur">
                    <span className={`apb-tel-dur-bar${Number(r.errors) > 0 ? ' is-error' : ''}`} style={{ width: `${Math.max(1, (Number(r.duration_ms) / longest) * 100)}%` }} />
                    <em>{durationText(Number(r.duration_ms))}</em></span></td>
                  <td className="num">{r.spans}</td>
                  <td className="num">{Number(r.errors) > 0 ? <span className="apb-tel-badge is-critical">{r.errors}</span> : '0'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && traces.length === 0 && !error && <p className="apb-tel-empty">{t('widget.telemetry.noTraces', { defaultValue: 'No traces match.' })}</p>}
        </div>
        {chosen && (
          <TraceDetail id={`${component.id}-detail`} traceId={chosen.trace_id} at={Date.parse(chosen.time)} call={call}
            logQueryName={p.logQueryName || undefined} logHref={logHref(chosen.trace_id)} actions={editMode ? [] : actions} onClose={() => setChosen(null)} />
        )}
      </div>
    </section>
  );
};
