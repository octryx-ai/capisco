import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { attributePairs } from './logModel';
import { criticalPath, durationText, isError, placeSpans, type SpanRow } from './traceModel';
import { colorOf } from './seriesModel';
import { useVizTheme } from '../../viz';
import { GraphNodeWorkflowAction } from '../graph/GraphNodeWorkflowAction';
import type { NodeAction } from '../graph/graphNodeActions';

interface Props {
  id: string;
  rows: SpanRow[];
  logHref?: (span: SpanRow) => string | null;
  actions?: NodeAction[];
  /** a span to mark (the span of the log line the trace was opened from) */
  highlightSpan?: string;
}

/** The spans of one trace as a waterfall: tree on the left, time bars on the right, the critical path outlined; one colour per service on the whole page. */
export const TraceWaterfall: React.FC<Props> = ({ id, rows, logHref, actions, highlightSpan }) => {
  const { t } = useTranslation();
  const spans = useMemo(() => placeSpans(rows), [rows]);
  const path = useMemo(() => criticalPath(spans), [spans]);
  const [open, setOpen] = useState<string | null>(null);
  const total = Math.max(1, ...spans.map((s) => s.end));
  const services = useMemo(() => [...new Set(spans.map((s) => s.service))], [spans]);
  const theme = useVizTheme();
  const serviceColor = (s: string) => colorOf(s, theme.categorical);
  const errors = spans.filter((s) => isError(s.status)).length;
  const root = spans[0];
  if (!spans.length) return <p className="apb-tel-status">{t('widget.telemetry.noSpans', { defaultValue: 'No spans for this trace.' })}</p>;
  return (
    <>
      <div className="apb-tel-trace-head">
        <strong>{root.service}: {root.name}</strong>
        <span>{durationText(total)}</span>
        <span>{t('widget.telemetry.spanCount', { defaultValue: '{{count}} spans', count: spans.length })}</span>
        <span className={`apb-tel-badge${errors ? ' is-critical' : ' is-ok'}`}>
          {errors ? t('widget.telemetry.errorCount', { defaultValue: '{{count}} errors', count: errors }) : t('widget.telemetry.noErrors', { defaultValue: 'No errors' })}
        </span>
        <div className="apb-tel-legend">
          {services.map((s) => <span key={s}><i className="apb-tel-span-dot" style={{ background: serviceColor(s) }} />{s}</span>)}
        </div>
      </div>
      <div className="apb-tel-waterfall">
        <div className="apb-tel-ruler" aria-hidden>
          <div />
          <div>{[0, 0.25, 0.5, 0.75, 1].map((f) => <span key={f}>{f ? durationText(total * f) : '0'}</span>)}</div>
        </div>
        {spans.map((s) => {
          const left = (s.offset_ms / total) * 100;
          const width = Math.max(0.3, (s.duration_ms / total) * 100);
          const isOpen = open === s.span_id;
          const href = logHref?.(s);
          return (
            <div key={s.span_id}>
              <button type="button" className={`apb-tel-span-row${isOpen ? ' is-open' : ''}${s.span_id === highlightSpan ? ' is-marked' : ''}`} aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : s.span_id)}>
                <span className="apb-tel-span-name" style={{ paddingLeft: 8 + s.depth * 14 }}>
                  <i className="apb-tel-span-dot" style={{ background: serviceColor(s.service) }} />
                  <span>{s.name}</span><em>{s.service}</em>
                </span>
                <span className="apb-tel-span-track">
                  <span className={`apb-tel-span-bar${isError(s.status) ? ' is-error' : ''}${path.has(s.span_id) ? ' is-critical-path' : ''}`}
                    style={{ left: `${left}%`, width: `${width}%`, background: serviceColor(s.service) }} />
                  <span className={`apb-tel-span-ms${left + width > 80 ? ' is-inside' : ''}`} style={left + width > 80 ? { right: `calc(${100 - left - width}% + 6px)` } : { left: `calc(${left + width}% + 4px)` }}>
                    {durationText(s.duration_ms)}
                  </span>
                </span>
              </button>
              {isOpen && (
                <div className="apb-tel-detail">
                  <dl className="apb-tel-kv">
                    <dt>span</dt><dd>{s.span_id}</dd>
                    <dt>{t('widget.telemetry.start', { defaultValue: 'start' })}</dt><dd>+{durationText(s.offset_ms)}</dd>
                    <dt>{t('widget.telemetry.duration', { defaultValue: 'duration' })}</dt><dd>{durationText(s.duration_ms)}</dd>
                    {s.kind && <><dt>kind</dt><dd>{s.kind}</dd></>}
                    {s.status && <><dt>status</dt><dd>{s.status}{s.status_message ? ` – ${s.status_message}` : ''}</dd></>}
                    {path.has(s.span_id) && <><dt /><dd>{t('widget.telemetry.onCriticalPath', { defaultValue: 'On the critical path' })}</dd></>}
                  </dl>
                  {attributePairs(s.attributes).length > 0 && (
                    <dl className="apb-tel-kv">{attributePairs(s.attributes).map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
                  )}
                  <div className="apb-tel-actions">
                    {href && <a className="apb-tel-btn" href={href}>{t('widget.telemetry.spanLogs', { defaultValue: 'Logs of this span' })}</a>}
                    {(actions || []).map((a, i) => a.kind === 'workflow' ? (
                      <GraphNodeWorkflowAction key={i} id={`${id}-${s.span_id}-action-${i}`} label={a.label} icon={a.icon}
                        workflow={a.workflow!} refreshQueries={a.refreshQueries} row={s as unknown as Record<string, unknown>} />
                    ) : null)}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
};
