import React from 'react';
import { Activity, StopCircle } from 'lucide-react';
import { durationCell, emptyRow } from './queryMonitorCells';

/** Running queries come first: they appear in no log while they run. */
export default function RunningQueriesTable({ runningQueries, onCancel, t }) {
  return (
    <div className="cx-table-card">
      <div className="data-management-sectionbar">
        <h2 className="data-management-sectionbar__title">
          <Activity size={14} aria-hidden="true" />
          {t('queryMonitor.runningNow', { defaultValue: 'Running right now' })}
          <span className="cx-badge cx-badge--sm">{runningQueries.length}</span>
        </h2>
      </div>
      <div className="overflow-x-auto">
        <table className="cx-table">
          <colgroup>
            <col style={{ width: '110px' }} />
            <col style={{ width: '20%' }} />
            <col style={{ width: '20%' }} />
            <col />
            <col style={{ width: '90px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{t('queryMonitor.for', { defaultValue: 'Running for' })}</th>
              <th scope="col">{t('queryMonitor.datasource', { defaultValue: 'Datasource' })}</th>
              <th scope="col">{t('queryMonitor.origin', { defaultValue: 'Origin' })}</th>
              <th scope="col">{t('queryMonitor.query', { defaultValue: 'Query' })}</th>
              <th scope="col"><span className="sr-only">{t('queryMonitor.actions', { defaultValue: 'Actions' })}</span></th>
            </tr>
          </thead>
          <tbody>
            {runningQueries.map((l) => (
              <tr key={l.id}>
                <td>{durationCell(l.runningMs, { slow: l.slow })}</td>
                <td><span className="data-management-truncate">{l.datasourceName || `#${l.datasourceId}`}</span></td>
                <td>
                  <span className="data-management-truncate">{l.origin}</span>
                  {l.originDetail && <div className="cx-table__desc">{l.originDetail}</div>}
                </td>
                <td><span className="data-management-sql" title={l.sql}>{l.sql}</span></td>
                <td style={{ textAlign: 'right' }}>
                  <button type="button" onClick={() => onCancel(l)} className="cx-btn cx-btn--danger">
                    <StopCircle size={13} />{t('queryMonitor.stop', { defaultValue: 'Stop' })}
                  </button>
                </td>
              </tr>
            ))}
            {runningQueries.length === 0 && emptyRow(5, t('queryMonitor.nothingRunning', { defaultValue: 'Nothing running' }))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
