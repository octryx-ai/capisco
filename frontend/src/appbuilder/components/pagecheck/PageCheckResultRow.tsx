import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, XCircle, MinusCircle } from 'lucide-react';
import type { QueryResult } from '../../utils/pageCheck';

/** One row of the report. On red, what the database said stands below it. */
export const PageCheckResultRow: React.FC<{ result: QueryResult }> = ({ result }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const red = result.outcome === 'red';
  const grey = result.outcome === 'grey';

  const reasonTexts: Record<string, string> = {
    'pageCheck.reason.noDataset': t('pageCheck.reason.noDataset',
      { defaultValue: 'No data source configured on this tile — it cannot run this query at all.' }),
    'pageCheck.reason.externalSource': t('pageCheck.reason.externalSource',
      { defaultValue: 'This tile queries an external data source directly; stage 0 does not check that path.' }),
    'pageCheck.reason.timeout': t('pageCheck.reason.timeout',
      { defaultValue: 'No answer within the time limit.' }),
    'pageCheck.reason.cancelled': t('pageCheck.reason.cancelled', { defaultValue: 'Cancelled.' }),
    'pageCheck.reason.notPermitted': t('pageCheck.reason.notPermitted',
      { defaultValue: 'Not permitted to query this data source.' })
  };
  const message = result.message ? (reasonTexts[result.message] ?? result.message) : null;

  return (
    <div className={red ? 'rounded bg-red-50 p-2 text-red-800' : grey ? 'rounded bg-gray-100 p-2 text-gray-700' : 'p-2'}>
      <button
        onClick={() => setOpen(o => !o)}
        className={`flex w-full items-center gap-2 text-left text-xs ${red || grey ? '' : 'text-gray-700 dark:text-gray-200'}`}
      >
        {red ? <XCircle size={14} className="shrink-0" />
          : grey ? <MinusCircle size={14} className="shrink-0" />
          : <CheckCircle2 size={14} className="shrink-0 text-green-600" />}
        <span className="font-mono">{result.query.label}</span>
        {result.query.datasetId && (
          <span className="text-[11px] opacity-70">
            {t('pageCheck.dataset', { defaultValue: 'dataset {{id}}', id: result.query.datasetId })}
          </span>
        )}
        {typeof result.durationMs === 'number' && (
          <span className="ml-auto text-[11px] opacity-70">{result.durationMs} ms</span>
        )}
      </button>

      {message && (
        <div className="mt-1 pl-6 text-[11px] leading-snug">
          {message}
          {result.sqlState && <span className="ml-2 opacity-70">SQLSTATE {result.sqlState}</span>}
        </div>
      )}

      {(open || red) && result.sql && (
        <div className="mt-1 overflow-x-auto pl-6">
          <pre className="whitespace-pre rounded bg-gray-900 p-2 text-[11px] text-gray-100">
            {result.sqlServer && result.sqlServer !== result.sql
              // The server appends the tenant filter and row-level permissions; a difference there is often the explanation.
              ? result.sqlServer
              : result.sql}
          </pre>
        </div>
      )}
    </div>
  );
};
