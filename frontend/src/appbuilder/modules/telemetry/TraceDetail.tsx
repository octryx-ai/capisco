import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useTelemetryCall } from './telemetryApi';
import { TraceWaterfall } from './TraceWaterfall';
import { LogTable } from './LogTable';
import type { LogRow } from './logModel';
import type { SpanRow } from './traceModel';
import type { NodeAction } from '../graph/graphNodeActions';

interface Props {
  id: string;
  traceId: string;
  /** the trace's start, to read only around it (epoch ms) */
  at?: number;
  call: ReturnType<typeof useTelemetryCall>['call'];
  logQueryName?: string;
  logHref?: (span: SpanRow) => string | null;
  actions: NodeAction[];
  /** inside a side window (with a close button) or on its own */
  onClose?: () => void;
}

/** One trace: the waterfall of its spans and, with a log page query, the log lines of the trace. */
export const TraceDetail: React.FC<Props> = ({ id, traceId, at, call, logQueryName, logHref, actions, onClose }) => {
  const { t } = useTranslation();
  const logs = useTelemetryCall(logQueryName);
  const [tab, setTab] = useState<'spans' | 'logs'>('spans');
  const [spans, setSpans] = useState<SpanRow[] | null>(null);
  const [lines, setLines] = useState<LogRow[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const window_ = at ? { from: String(at - 3600000), to: String(at + 3600000) } : { from: '-7d' };

  useEffect(() => {
    let live = true;
    setSpans(null); setLines(null); setError(null);
    call({ view: 'trace', traceId, ...window_ }, 5000)
      .then((a) => { if (live) setSpans(a.rows as SpanRow[]); })
      .catch((e) => { if (live) setError(e?.message || String(e)); });
    return () => { live = false; };
  }, [traceId, call]);
  useEffect(() => {
    if (tab !== 'logs' || lines || !logs.ready) return;
    logs.call({ view: 'lines', traceId, ...window_ }, 500).then((a) => setLines(a.rows as LogRow[])).catch((e) => setError(e?.message || String(e)));
  }, [tab, lines, logs.ready, traceId]);

  return (
    <div className={onClose ? 'apb-tel-drawer is-wide' : 'apb-tel-trace'}>
      <div className="apb-tel-drawer-head">
        <strong>{t('widget.telemetry.trace', { defaultValue: 'Trace' })}</strong>
        <span className="apb-tel-time">{traceId}</span>
        <span className="apb-tel-grow" />
        {onClose && <button type="button" className="apb-tel-icon" onClick={onClose} aria-label={t('widget.telemetry.close', { defaultValue: 'Close' })}><X size={14} /></button>}
      </div>
      {logs.ready && (
        <div className="apb-tel-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'spans'} className={tab === 'spans' ? 'is-on' : ''} onClick={() => setTab('spans')}>
            {t('widget.telemetry.spans', { defaultValue: 'Spans' })}</button>
          <button type="button" role="tab" aria-selected={tab === 'logs'} className={tab === 'logs' ? 'is-on' : ''} onClick={() => setTab('logs')}>
            {t('widget.telemetry.traceLogs', { defaultValue: 'Logs of this trace' })}</button>
        </div>
      )}
      {error && <div className="apb-tel-error" role="alert">{error}</div>}
      <div className="apb-tel-drawer-body">
        {tab === 'spans' && (spans ? <TraceWaterfall id={id} rows={spans} logHref={logHref} actions={actions} />
          : <p className="apb-tel-status">{t('widget.telemetry.loading', { defaultValue: 'Loading…' })}</p>)}
        {tab === 'logs' && (lines ? (
          lines.length ? <LogTable rows={lines} columns={[]} search="" selected={selected} onSelect={(i) => setSelected(selected === i ? null : i)} />
            : <p className="apb-tel-status">{t('widget.telemetry.noLines', { defaultValue: 'No log lines match.' })}</p>
        ) : <p className="apb-tel-status">{t('widget.telemetry.loading', { defaultValue: 'Loading…' })}</p>)}
      </div>
    </div>
  );
};
