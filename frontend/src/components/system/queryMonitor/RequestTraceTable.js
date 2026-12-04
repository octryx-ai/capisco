import React from 'react';
import { duration, durationCell, emptyRow } from './queryMonitorCells';

const spanColor = (art) => ({
  HTTP: 'bg-accent-3-600', SQL: 'bg-accent-2-600', WORKFLOW: 'bg-accent-1-600', PHASE: 'bg-accent-6-600'
}[art] || 'bg-gray-400');

/** Traced requests, each expandable into a waterfall of its spans. */
export default function RequestTraceTable({ traceState, open, setOpen, t }) {
  // The measurement returns phase KEYS, not texts; the labels belong here so they follow the language.
  const sectionName = (entryKey) => ({
    'dataset.load': t('queryMonitor.phase.datasetLoad', { defaultValue: 'Load dataset' }),
    'acl.check': t('queryMonitor.phase.acl', { defaultValue: 'Check permissions' }),
    'query.validate': t('queryMonitor.phase.validate', { defaultValue: 'Validate query' }),
    'rls.apply': t('queryMonitor.phase.rls', { defaultValue: 'Row-level security' }),
    'datasources.resolve': t('queryMonitor.phase.datasources', { defaultValue: 'Resolve datasources' }),
    'connection.acquire': t('queryMonitor.phase.connection', { defaultValue: 'Get connection' }),
    'query.execute': t('queryMonitor.phase.execute', { defaultValue: 'Run query and map rows' })
  }[entryKey] || entryKey);

  return (
    <table className="cx-table">
      <colgroup>
        <col style={{ width: '110px' }} />
        <col />
        <col style={{ width: '80px' }} />
        <col style={{ width: '180px' }} />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">{t('queryMonitor.duration', { defaultValue: 'Duration' })}</th>
          <th scope="col">{t('queryMonitor.request', { defaultValue: 'Request' })}</th>
          <th scope="col" style={{ textAlign: 'right' }}>{t('queryMonitor.steps', { defaultValue: 'Steps' })}</th>
          <th scope="col">{t('queryMonitor.when', { defaultValue: 'When' })}</th>
        </tr>
      </thead>
      <tbody>
        {traceState.traces.map((sp) => {
          const isOpen = open === sp.id;
          const total = Math.max(sp.totalMs, 1);
          return (
            <React.Fragment key={sp.id}>
              <tr onClick={() => setOpen(isOpen ? null : sp.id)} className="cx-row--link" aria-expanded={isOpen}>
                <td>{durationCell(sp.totalMs, { slow: sp.totalMs >= 300, failed: sp.totalMs >= 1000 })}</td>
                <td><span className="data-management-sql" title={sp.name}>{sp.name}</span></td>
                <td className="data-management-num data-management-muted">{sp.spans.length}</td>
                <td className="data-management-muted" style={{ whiteSpace: 'nowrap' }}>
                  {String(sp.startedAt || '').replace('T', ' ').slice(11, 19)}
                  {sp.user ? ` · ${sp.user}` : ''}
                </td>
              </tr>
              {isOpen && (
                <tr className="data-management-empty-row">
                  <td colSpan={4} style={{ background: 'var(--apb-surface-sunken)' }}>
                    {/* Waterfall: every bar sits where its span began, the indentation shows its parent. */}
                    {sp.spans.map((x, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs mb-1">
                        <span className="w-64 truncate"
                              style={{ paddingLeft: `${x.depth * 14}px`, color: 'var(--apb-text)' }}
                              title={x.name}>
                          {x.kind === 'PHASE' ? sectionName(x.name) : x.name}
                        </span>
                        <div className="flex-1 relative h-3 rounded" style={{ background: 'var(--apb-surface)' }}>
                          <div className={`absolute top-0 h-3 rounded ${spanColor(x.kind)}`}
                               style={{ left: `${(x.offsetMs / total) * 100}%`,
                                        width: `${Math.max(0.6, (x.ms / total) * 100)}%`,
                                        opacity: x.kind === 'HTTP' ? 0.35 : 1 }}
                               title={`+${x.offsetMs} ms`} />
                        </div>
                        <span className="w-16 text-right tabular-nums data-management-muted">+{x.offsetMs}</span>
                        <span className="w-16 text-right tabular-nums" style={{ color: 'var(--apb-text)' }}>{x.ms} ms</span>
                        <span className="w-24 truncate data-management-muted">{x.note || ''}</span>
                      </div>
                    ))}
                    <div className="flex items-center gap-2 text-[11px] mt-1 data-management-muted">
                      <span className="w-64" />
                      <div className="flex-1 flex justify-between"><span>0</span><span>{duration(sp.totalMs)}</span></div>
                      <span className="w-16" /><span className="w-16" /><span className="w-24" />
                    </div>
                  </td>
                </tr>
              )}
            </React.Fragment>
          );
        })}
        {traceState.traces.length === 0 && emptyRow(4, traceState.enabled
          ? t('queryMonitor.traceWaiting', { defaultValue: 'Tracing - open the slow page now' })
          : t('queryMonitor.traceNone', { defaultValue: 'Nothing traced. Switch tracing on first.' }))}
      </tbody>
    </table>
  );
}
