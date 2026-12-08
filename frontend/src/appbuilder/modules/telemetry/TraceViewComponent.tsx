import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import type { ComponentRenderProps } from '../registry';
import { parseNodeActions } from '../graph/graphNodeActions';
import { resolveI18n, substituteVars } from '../../utils/textResolve';
import { filterParam, useTelemetryCall } from './telemetryApi';
import { logTime, RANGES } from './logModel';
import { durationText, type SpanRow } from './traceModel';
import { TraceWaterfall } from './TraceWaterfall';
import { windowOf } from './useLogView';
import './telemetry.css';

interface TraceRow { trace_id: string; time: string; service: string; name: string; duration_ms: number; spans: number; errors: number }

/** Traces of a telemetry source: a searchable list, and one trace as a waterfall (also straight from a page parameter). */
export const TraceViewComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const { call, ready } = useTelemetryCall(p.queryName);
  const fixed = substituteVars(String(p.traceId || ''), null).trim();
  const actions = useMemo(() => parseNodeActions(p.spanActions), [p.spanActions]);
  const [range, setRange] = useState(String(p.defaultRange || '-1h'));
  const [search, setSearch] = useState('');
  const [service, setService] = useState('');
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [minMs, setMinMs] = useState('');
  const [traces, setTraces] = useState<TraceRow[]>([]);
  const [chosen, setChosen] = useState<string>('');
  const [spans, setSpans] = useState<SpanRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const traceId = fixed || chosen;

  const loadList = useCallback(async () => {
    if (!ready || fixed) return;
    const w = windowOf(range);
    setLoading(true);
    setError(null);
    try {
      const include: Record<string, string[]> = service ? { service: [service] } : {};
      const answer = await call({ view: 'list', from: String(w.from), to: String(w.to), q: search.trim() || undefined,
        include: filterParam(include), minDurationMs: minMs || undefined }, Math.min(1000, Number(p.limit) || 100));
      const rows = answer.rows as TraceRow[];
      setTraces(errorsOnly ? rows.filter((r) => Number(r.errors) > 0) : rows);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [ready, fixed, range, search, service, minMs, errorsOnly, call, p.limit]);

  useEffect(() => { const timer = window.setTimeout(() => void loadList(), 250); return () => window.clearTimeout(timer); }, [loadList]);

  useEffect(() => {
    if (!ready || !traceId) { setSpans([]); return; }
    let live = true;
    setLoading(true);
    setError(null);
    call({ view: 'trace', traceId, from: '-7d' }, 5000)
      .then((a) => { if (live) setSpans(a.rows as SpanRow[]); })
      .catch((e) => { if (live) setError(e?.message || String(e)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [ready, traceId, call]);

  if (!ready) {
    return editMode ? (
      <p className="apb-tel-status" style={{ padding: 8 }}>
        {t('widget.telemetry.chooseTraces', { defaultValue: 'Choose a page query of the provider telemetry.traces.' })}
      </p>
    ) : null;
  }
  const title = component.content ? resolveI18n(String(component.content)) : '';
  const logHref = (s: SpanRow) => (p.logLink ? String(p.logLink).replace('{trace_id}', encodeURIComponent(traceId))
    .replace('{span_id}', encodeURIComponent(s.span_id)) : null);
  return (
    <section className="apb-tel" aria-label={title || t('widget.telemetry.traces', { defaultValue: 'Traces' })}>
      {title && <h3 className="apb-tel-title">{title}</h3>}
      {error && <div className="apb-tel-error" role="alert">{error}</div>}
      {traceId ? (
        <>
          {!fixed && (
            <div className="apb-tel-bar">
              <button type="button" className="apb-tel-btn" onClick={() => setChosen('')}>
                <ArrowLeft size={13} /> {t('widget.telemetry.backToList', { defaultValue: 'All traces' })}
              </button>
              <span className="apb-tel-status">{traceId}</span>
            </div>
          )}
          {loading ? <p className="apb-tel-status">{t('widget.telemetry.loading', { defaultValue: 'Loading…' })}</p>
            : <TraceWaterfall id={component.id} rows={spans} logHref={logHref} actions={editMode ? [] : actions} />}
        </>
      ) : (
        <>
          <div className="apb-tel-bar">
            <input className="apb-tel-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder={t('widget.telemetry.searchOperation', { defaultValue: 'Search the operation' })}
              aria-label={t('widget.telemetry.searchOperation', { defaultValue: 'Search the operation' })} />
            <input className="apb-tel-select" value={service} onChange={(e) => setService(e.target.value)} style={{ width: 130 }}
              placeholder={t('widget.telemetry.service', { defaultValue: 'Service' })} aria-label={t('widget.telemetry.service', { defaultValue: 'Service' })} />
            <input className="apb-tel-select" value={minMs} inputMode="numeric" onChange={(e) => setMinMs(e.target.value.replace(/\D/g, ''))}
              style={{ width: 110 }} placeholder={t('widget.telemetry.minMs', { defaultValue: 'At least ms' })}
              aria-label={t('widget.telemetry.minMs', { defaultValue: 'At least ms' })} />
            <select className="apb-tel-select" value={range} onChange={(e) => setRange(e.target.value)}
              aria-label={t('widget.telemetry.range', { defaultValue: 'Time range' })}>
              {RANGES.map((r) => <option key={r.key} value={r.key}>{t(`widget.telemetry.range${r.key}`, { defaultValue: r.label })}</option>)}
            </select>
            <button type="button" className={`apb-tel-btn${errorsOnly ? ' is-on' : ''}`} aria-pressed={errorsOnly} onClick={() => setErrorsOnly(!errorsOnly)}>
              {t('widget.telemetry.errorsOnly', { defaultValue: 'With errors' })}
            </button>
            <button type="button" className="apb-tel-btn" onClick={() => void loadList()} aria-label={t('widget.telemetry.reload', { defaultValue: 'Reload' })}>
              <RefreshCw size={13} />
            </button>
          </div>
          <div className="apb-tel-waterfall">
            <table className="apb-tel-table">
              <thead><tr>
                <th>{t('widget.telemetry.start', { defaultValue: 'Start' })}</th>
                <th>{t('widget.telemetry.operation', { defaultValue: 'Operation' })}</th>
                <th style={{ textAlign: 'right' }}>{t('widget.telemetry.duration', { defaultValue: 'Duration' })}</th>
                <th style={{ textAlign: 'right' }}>{t('widget.telemetry.spans', { defaultValue: 'Spans' })}</th>
                <th style={{ textAlign: 'right' }}>{t('widget.telemetry.errors', { defaultValue: 'Errors' })}</th>
              </tr></thead>
              <tbody>
                {traces.map((r) => (
                  <tr key={r.trace_id} className="is-clickable" tabIndex={0} onClick={() => setChosen(r.trace_id)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setChosen(r.trace_id); } }}>
                    <td className="apb-tel-time">{logTime(r.time)}</td>
                    <td><span className="apb-tel-svc">{r.service}</span> {r.name}</td>
                    <td className="num">{durationText(Number(r.duration_ms))}</td>
                    <td className="num">{r.spans}</td>
                    <td className="num">{Number(r.errors) > 0 ? <span className="apb-tel-badge is-critical">{r.errors}</span> : '0'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && traces.length === 0 && !error && (
              <p className="apb-tel-status" style={{ padding: 8 }}>{t('widget.telemetry.noTraces', { defaultValue: 'No traces match.' })}</p>
            )}
          </div>
        </>
      )}
    </section>
  );
};
