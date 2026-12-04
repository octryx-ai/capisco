import React from 'react';
import { ArrowRight, Database } from 'lucide-react';

/** The kept plans with their last outcome, beside the model's saved versions. */
export default function HistoryView({ plans, versions }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="cx-table-card">
        <div className="data-management-sectionbar">
          <span className="data-management-kpi__label">Plans</span>
        </div>
        {plans.length === 0 && (
          <p className="p-4 text-sm text-gray-500 dark:text-gray-400">None kept yet.</p>
        )}
        <ul className="divide-y divide-gray-100 dark:divide-gray-700/60 text-sm">
          {plans.map(p => (
            <li key={p.uuid} className="px-4 py-3">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-gray-500 dark:text-gray-400 shrink-0" />
                <span className="text-gray-900 dark:text-gray-100">
                  {p.dataSource} / {p.schema}
                </span>
                <span className={`ml-auto badge ${
                  p.lastOutcome === 'DONE' ? 'badge-success'
                    : p.lastOutcome === 'NEVER_APPLIED' ? 'badge-neutral' : 'badge-danger'}`}>
                  {p.lastOutcome}
                </span>
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                {p.steps} step(s){p.destructive ? ' · destroys data' : ''} · {p.createdBy}
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="cx-table-card">
        <div className="data-management-sectionbar">
          <span className="data-management-kpi__label">Model versions</span>
        </div>
        {versions.length === 0 && (
          <p className="p-4 text-sm text-gray-500 dark:text-gray-400">
            As adopted - nothing edited yet.
          </p>
        )}
        <ul className="divide-y divide-gray-100 dark:divide-gray-700/60 text-sm">
          {versions.map(v => (
            <li key={v.version} className="px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="badge badge-info">v{v.version}</span>
                <ArrowRight className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400" />
                <span className="text-gray-700 dark:text-gray-300">{v.objects} objects</span>
                <span className="ml-auto text-xs text-gray-500 dark:text-gray-400">
                  {v.changedBy}
                </span>
              </div>
              {v.note && (
                <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">{v.note}</div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
