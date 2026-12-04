import React from 'react';
import { Play, StopCircle } from 'lucide-react';

/**
 * Query monitoring sees only the database, so a two-second call with a ninety-millisecond query looks fine.
 * Request tracing covers the whole call and is switched on only while reproducing a slow page.
 */
export default function RequestTraceControls({ traceState, onToggle, onClear, t }) {
  return (
    <div className="data-management-notice" style={{ marginBottom: 12, alignItems: 'center' }}>
      <div style={{ flex: 1 }}>
        {t('queryMonitor.traceHint', {
          defaultValue: 'Traces every request end to end - filter chain, permissions, security, queries, serialisation.' })}
        <div className="data-management-muted" style={{ marginTop: 2 }}>
          {t('queryMonitor.traceOffByDefault', {
            defaultValue: 'Off by default. Switch on, reproduce the slow page, switch off again.' })}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {traceState.traces.length > 0 && (
          <button type="button" onClick={onClear} className="cx-btn">
            {t('queryMonitor.traceClear', { defaultValue: 'Clear' })}
          </button>
        )}
        <button type="button" onClick={() => onToggle(!traceState.enabled)}
                className={traceState.enabled ? 'cx-btn cx-btn--danger' : 'cx-btn cx-btn--primary'}>
          {traceState.enabled
            ? <><StopCircle size={13} />{t('queryMonitor.traceStop', { defaultValue: 'Stop tracing' })}</>
            : <><Play size={13} />{t('queryMonitor.traceStart', { defaultValue: 'Start tracing' })}</>}
        </button>
      </div>
    </div>
  );
}
