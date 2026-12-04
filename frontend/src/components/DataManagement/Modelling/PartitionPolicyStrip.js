import React from 'react';
import { CalendarClock } from 'lucide-react';

/**
 * The partition policy of one table, edited in place on the table it governs. Answering it two clicks
 * away from the table is how the answer ends up wrong.
 */
export default function PartitionPolicyStrip({ table, setPolicy }) {
  const policy = table.facts?.partitionPolicy || null;

  if (!policy) {
    return (
      <div className="px-4 py-2.5 border-t border-gray-200 dark:border-gray-700
        bg-gray-50/60 dark:bg-gray-900/10 flex items-center gap-2">
        <CalendarClock className="w-4 h-4 text-gray-600 dark:text-gray-300 shrink-0" />
        <span className="text-xs text-gray-600 dark:text-gray-300">
          Partitions are modelled one by one.
        </span>
        <button
          onClick={() => setPolicy(table.name,
            { every: 'MONTH', ahead: 3, retain: null, action: 'DETACH' })}
          className="btn-link text-xs ml-auto">
          make it a policy
        </button>
      </div>
    );
  }

  const set = (patch) => setPolicy(table.name, { ...policy, ...patch });

  return (
    <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-700
      bg-gray-50/60 dark:bg-gray-900/10 space-y-2">
      <div className="flex items-center gap-2">
        <CalendarClock className="w-4 h-4 text-gray-600 dark:text-gray-300 shrink-0" />
        <span className="text-xs font-semibold
 text-gray-800 dark:text-gray-300">Partition policy</span>
        <button onClick={() => setPolicy(table.name, null)}
          className="btn-link text-xs ml-auto">drop the policy</button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <label className="text-gray-600 dark:text-gray-300">every</label>
        <select value={policy.every} onChange={e => set({ every: e.target.value })}
          className="px-2 py-1 text-xs">
          {['DAY', 'WEEK', 'MONTH', 'YEAR'].map(v => (
            <option key={v} value={v}>{v.toLowerCase()}</option>
          ))}
        </select>
        <label className="text-gray-600 dark:text-gray-300">keep</label>
        <input type="number" min={1} value={policy.ahead}
          onChange={e => set({ ahead: Number(e.target.value) })}
          className="px-2 py-1 text-xs w-16" />
        <span className="text-gray-600 dark:text-gray-300">ahead</span>
        <label className="text-gray-600 dark:text-gray-300 ml-2">after</label>
        <input type="number" min={0} value={policy.retain ?? ''}
          placeholder="never"
          onChange={e => set({ retain: e.target.value === '' ? null : Number(e.target.value) })}
          className="px-2 py-1 text-xs w-20" />
        <select value={policy.action} onChange={e => set({ action: e.target.value })}
          className="px-2 py-1 text-xs">
          <option value="DETACH">detach</option>
          <option value="DROP">drop</option>
        </select>
      </div>
      <p className="text-xs text-gray-600 dark:text-gray-300">
        {policy.retain
          ? (policy.action === 'DROP'
            ? `Partitions older than ${policy.retain} ${policy.every.toLowerCase()}(s) are `
              + 'destroyed with their rows. Detaching keeps them in a table of their own.'
            : `Partitions older than ${policy.retain} ${policy.every.toLowerCase()}(s) leave `
              + 'the parent. The rows are kept - queries just stop seeing them.')
          : 'Nothing is ever retired. Old partitions stay until somebody says otherwise.'}
      </p>
    </div>
  );
}
