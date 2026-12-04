import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2 } from 'lucide-react';
import { num, words } from './housekeepingText';

/** What the last manual run did, one line per rule. */
export default function HousekeepingRunReport({ report }) {
  const { t } = useTranslation();
  const T = words(t);
  return (
    <div className="mt-4 p-4 rounded border border-gray-200 dark:border-gray-700
      bg-white dark:bg-gray-800">
      <h2 className="font-semibold mb-2 text-gray-900 dark:text-gray-100
        flex items-center gap-2">
        <CheckCircle2 size={16} /> {T('housekeeping.runReport', 'What that run did')}
      </h2>
      <ul className="text-sm space-y-1">
        {report.map((r) => (
          <li key={r.id} className="text-gray-700 dark:text-gray-300">
            <span className="font-mono">{r.id}</span>{' — '}
            {r.skipped
              ? T('housekeeping.reportSkipped', 'skipped: {{why}}', { why: r.skipped })
              : r.problem
                ? T('housekeeping.reportFailed', 'failed: {{why}}', { why: r.problem })
                : T('housekeeping.reportDid', 'matched {{matched}}, removed {{removed}}',
                    { matched: num(r.matched), removed: num(r.removed) })
                  + (r.dryRun ? ` ${T('housekeeping.reportedOnly', '(reported only)')}` : '')}
          </li>
        ))}
      </ul>
    </div>
  );
}
