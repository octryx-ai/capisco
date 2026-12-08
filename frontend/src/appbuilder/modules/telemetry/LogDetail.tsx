import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, Columns, ExternalLink, Minus, Plus, X } from 'lucide-react';
import { attributePairs, logTime, severityTone, type LogRow } from './logModel';
import { LogTable } from './LogTable';
import { TraceWaterfall } from './TraceWaterfall';
import { useTelemetryCall } from './telemetryApi';
import type { SpanRow } from './traceModel';
import { GraphNodeWorkflowAction } from '../graph/GraphNodeWorkflowAction';
import type { NodeAction } from '../graph/graphNodeActions';

interface Props {
  id: string;
  row: LogRow;
  position: string;
  onClose: () => void;
  onStep: (delta: number) => void;
  onToggle: (field: string, value: string, exclude: boolean) => void;
  onAddColumn: (field: string) => void;
  context: (row: LogRow) => Promise<LogRow[]>;
  traceQueryName?: string;
  traceHref: string | null;
  actions: NodeAction[];
}

type Tab = 'fields' | 'context' | 'trace';

/** The side window of one log line: its fields (filter, leave out, show as column), the lines around it and its trace. */
export const LogDetail: React.FC<Props> = (p) => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('fields');
  const [around, setAround] = useState<LogRow[] | null>(null);
  const [spans, setSpans] = useState<SpanRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const traces = useTelemetryCall(p.traceQueryName);
  const row = p.row;
  const canTrace = !!row.trace_id && traces.ready;

  useEffect(() => { setAround(null); setSpans(null); setError(null); if (tab === 'trace' && !row.trace_id) setTab('fields'); }, [row]);
  useEffect(() => {
    if (tab === 'context' && !around) p.context(row).then(setAround).catch((e) => setError(e?.message || String(e)));
    if (tab === 'trace' && canTrace && !spans) {
      const at = Date.parse(row.time);
      traces.call({ view: 'trace', traceId: row.trace_id, from: String(at - 3600000), to: String(at + 3600000) }, 5000)
        .then((a) => setSpans(a.rows as SpanRow[])).catch((e) => setError(e?.message || String(e)));
    }
  }, [tab, row, around, spans, canTrace]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
      if (e.key === 'Escape') p.onClose();
      if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); p.onStep(1); }
      if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); p.onStep(-1); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [p.onClose, p.onStep]);

  const fields: [string, string][] = [
    ['severity', row.severity], ['service', row.service], ['host', row.host || ''],
    ...attributePairs(row.attributes).map(([k, v]) => [`attr.${k}`, v] as [string, string]),
    ...attributePairs(row.resource).filter(([k]) => k !== 'host.name').map(([k, v]) => [`resource.${k}`, v] as [string, string])
  ].filter(([, v]) => v !== '') as [string, string][];
  const tone = severityTone(row.severity);
  const tabs: [Tab, string][] = [['fields', t('widget.telemetry.fields', { defaultValue: 'Fields' })],
    ['context', t('widget.telemetry.context', { defaultValue: 'Lines around it' })],
    ...(canTrace ? [['trace', t('widget.telemetry.trace', { defaultValue: 'Trace' })] as [Tab, string]] : [])];

  return (
    <aside className="apb-tel-drawer" aria-label={t('widget.telemetry.lineDetail', { defaultValue: 'Log line' })}>
      <div className="apb-tel-drawer-head">
        <span className={`apb-tel-badge is-${tone === 'critical' ? 'critical' : tone === 'warning' ? 'warning' : 'ok'}`}>{row.severity || '–'}</span>
        <span className="apb-tel-time">{logTime(row.time)}</span>
        <strong className="apb-tel-svc">{row.service}</strong>
        <span className="apb-tel-grow" />
        <span className="apb-tel-status">{p.position}</span>
        <button type="button" className="apb-tel-icon" onClick={() => p.onStep(-1)} aria-label={t('widget.telemetry.previous', { defaultValue: 'Previous line' })}><ChevronUp size={14} /></button>
        <button type="button" className="apb-tel-icon" onClick={() => p.onStep(1)} aria-label={t('widget.telemetry.next', { defaultValue: 'Next line' })}><ChevronDown size={14} /></button>
        <button type="button" className="apb-tel-icon" onClick={p.onClose} aria-label={t('widget.telemetry.close', { defaultValue: 'Close' })}><X size={14} /></button>
      </div>
      <pre className="apb-tel-body-text">{row.body}</pre>
      {(p.actions.length > 0 || p.traceHref) && (
        <div className="apb-tel-actions">
          {p.actions.map((a, i) => a.kind === 'workflow' ? (
            <GraphNodeWorkflowAction key={i} id={`${p.id}-action-${i}`} label={a.label} icon={a.icon}
              workflow={a.workflow!} refreshQueries={a.refreshQueries} row={row as unknown as Record<string, unknown>} />
          ) : null)}
          {p.traceHref && <a className="apb-tel-btn" href={p.traceHref}><ExternalLink size={13} /> {t('widget.telemetry.openTrace', { defaultValue: 'Open trace' })}</a>}
        </div>
      )}
      <div className="apb-tel-tabs" role="tablist">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>
      {error && <div className="apb-tel-error" role="alert">{error}</div>}
      <div className="apb-tel-drawer-body" role="tabpanel">
        {tab === 'fields' && (
          <table className="apb-tel-fields">
            <tbody>
              {fields.map(([k, v]) => (
                <tr key={k}>
                  <th>{k}</th>
                  <td>{v}</td>
                  <td className="apb-tel-field-tools">
                    <button type="button" className="apb-tel-icon is-quiet" onClick={() => p.onToggle(k, v, false)}
                      title={t('widget.telemetry.onlyThis', { defaultValue: 'Only {{key}} = {{value}}', key: k, value: v })}><Plus size={12} /></button>
                    <button type="button" className="apb-tel-icon is-quiet" onClick={() => p.onToggle(k, v, true)}
                      title={t('widget.telemetry.notThis', { defaultValue: 'Not {{key}} = {{value}}', key: k, value: v })}><Minus size={12} /></button>
                    <button type="button" className="apb-tel-icon is-quiet" onClick={() => p.onAddColumn(k)}
                      title={t('widget.telemetry.asColumn', { defaultValue: 'Show as column' })}><Columns size={12} /></button>
                  </td>
                </tr>
              ))}
              {row.trace_id && <tr><th>trace</th><td>{row.trace_id}</td><td /></tr>}
              {row.span_id && <tr><th>span</th><td>{row.span_id}</td><td /></tr>}
            </tbody>
          </table>
        )}
        {tab === 'context' && (around ? (
          <LogTable rows={around} columns={[]} search="" selected={null} onSelect={() => undefined}
            anchor={(r) => r.time === row.time && r.body === row.body} />
        ) : <p className="apb-tel-status">{t('widget.telemetry.loading', { defaultValue: 'Loading…' })}</p>)}
        {tab === 'trace' && (spans ? <TraceWaterfall id={`${p.id}-trace`} rows={spans} highlightSpan={row.span_id} />
          : <p className="apb-tel-status">{t('widget.telemetry.loading', { defaultValue: 'Loading…' })}</p>)}
      </div>
    </aside>
  );
};
