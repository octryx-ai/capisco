import React from 'react';
import { durationCell, emptyRow } from './queryMonitorCells';

/** Single recorded queries, slowest or newest first; a row opens its detail. */
export default function QueryLogTable({ entries, onSelect, t }) {
  return (
    <table className="cx-table">
      <colgroup>
        <col style={{ width: '110px' }} />
        <col style={{ width: '16%' }} />
        <col style={{ width: '16%' }} />
        <col />
        <col style={{ width: '70px' }} />
        <col style={{ width: '160px' }} />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">{t('queryMonitor.duration', { defaultValue: 'Duration' })}</th>
          <th scope="col">{t('queryMonitor.datasource', { defaultValue: 'Datasource' })}</th>
          <th scope="col">{t('queryMonitor.origin', { defaultValue: 'Origin' })}</th>
          <th scope="col">{t('queryMonitor.query', { defaultValue: 'Query' })}</th>
          <th scope="col" style={{ textAlign: 'right' }}>{t('queryMonitor.rows', { defaultValue: 'Rows' })}</th>
          <th scope="col">{t('queryMonitor.when', { defaultValue: 'When' })}</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((q) => (
          <tr key={q.id} className="cx-row--link" onClick={() => onSelect(q)}>
            <td>{durationCell(q.durationMs, { slow: q.slow, failed: q.status !== 'SUCCESS' })}</td>
            <td><span className="data-management-truncate">{q.datasourceName || `#${q.datasourceId}`}</span></td>
            <td>
              <span className="data-management-truncate">{q.origin}</span>
              {q.originDetail && <div className="cx-table__desc">{q.originDetail}</div>}
            </td>
            <td>
              <span className="data-management-sql" title={q.sql}>{q.sql}</span>
              {q.status !== 'SUCCESS' && (
                <div className="cx-table__desc" style={{ color: 'var(--cs-danger-ink, #c23030)' }} title={q.errorMessage}>
                  {q.errorMessage}
                </div>
              )}
            </td>
            <td className="data-management-num">{q.rowCount ?? '—'}</td>
            <td className="data-management-muted" style={{ whiteSpace: 'nowrap' }}>
              {String(q.executedAt || '').replace('T', ' ').slice(0, 19)}
            </td>
          </tr>
        ))}
        {entries.length === 0 && emptyRow(6, t('queryMonitor.nothingRecorded', { defaultValue: 'Nothing recorded in this period' }))}
      </tbody>
    </table>
  );
}
