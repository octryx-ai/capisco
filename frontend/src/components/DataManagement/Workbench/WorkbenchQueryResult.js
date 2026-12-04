import React from 'react';
import { AlertTriangle, Terminal } from 'lucide-react';

export default function WorkbenchQueryResult({ result, t }) {
  return (
    <div className="cx-table-card">
      <div className="data-management-sectionbar">
        <h3 className="data-management-sectionbar__title">
          {result.truncated
            ? <AlertTriangle size={14} aria-hidden="true" style={{ color: 'var(--cs-warn, #d97706)' }} />
            : <Terminal size={14} aria-hidden="true" />}
          {result.message}
        </h3>
        {result.truncated && (
          <span className="cx-badge cx-badge--warn">
            {t('workbench.truncated', { defaultValue: 'Truncated' })}
          </span>
        )}
      </div>
      <div className="query-workbench-result-scroll">
        <table className="cx-table query-workbench-result">
          <thead>
            <tr>
              {result.columns.map(c => <th key={c} scope="col">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row, i) => (
              <tr key={i}>
                {result.columns.map(c => (
                  <td key={c}>
                    {row[c] === null || row[c] === undefined
                      ? <span className="query-workbench-null">null</span>
                      : String(row[c])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
