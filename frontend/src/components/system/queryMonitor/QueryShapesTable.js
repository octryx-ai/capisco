import React from 'react';
import { duration, durationCell, emptyRow } from './queryMonitorCells';

/** Recorded queries grouped by their shape, with runs, average, worst and failures. */
export default function QueryShapesTable({ shapes, onShowExample, t }) {
  return (
    <table className="cx-table">
      <colgroup>
        <col />
        <col style={{ width: '80px' }} />
        <col style={{ width: '100px' }} />
        <col style={{ width: '100px' }} />
        <col style={{ width: '90px' }} />
        <col style={{ width: '120px' }} />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">{t('queryMonitor.shape', { defaultValue: 'Query shape' })}</th>
          <th scope="col" style={{ textAlign: 'right' }}>{t('queryMonitor.count', { defaultValue: 'Runs' })}</th>
          <th scope="col" style={{ textAlign: 'right' }}>{t('queryMonitor.avg', { defaultValue: 'Average' })}</th>
          <th scope="col" style={{ textAlign: 'right' }}>{t('queryMonitor.max', { defaultValue: 'Worst' })}</th>
          <th scope="col" style={{ textAlign: 'right' }}>{t('queryMonitor.failures', { defaultValue: 'Failures' })}</th>
          <th scope="col"><span className="sr-only">{t('queryMonitor.actions', { defaultValue: 'Actions' })}</span></th>
        </tr>
      </thead>
      <tbody>
        {shapes.map((f) => (
          <tr key={f.fingerprint}>
            <td><span className="data-management-sql" title={f.fingerprint}>{f.fingerprint}</span></td>
            <td className="data-management-num">{f.count}</td>
            <td className="data-management-num">{durationCell(f.avgMs, { slow: f.slow })}</td>
            <td className="data-management-num">{duration(f.maxMs)}</td>
            <td className="data-management-num">
              {f.failures > 0
                ? <span className="cx-badge data-management-badge--danger">{f.failures}</span>
                : <span className="data-management-muted">—</span>}
            </td>
            <td style={{ textAlign: 'right' }}>
              <button type="button" onClick={() => onShowExample(f.exampleId)} className="data-management-link">
                {t('queryMonitor.example', { defaultValue: 'Show example' })}
              </button>
            </td>
          </tr>
        ))}
        {shapes.length === 0 && emptyRow(6, t('queryMonitor.nothingRecorded', { defaultValue: 'Nothing recorded in this period' }))}
      </tbody>
    </table>
  );
}
