import React from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import { VERDICT_STYLE } from './schemaModelStyles';

/** Where an environment no longer matches the model, with a way to accept unclaimed objects. */
export default function DriftView({ drift, onAcknowledge }) {
  if (!drift) {
    return (
      <div className="cx-table-card data-management-empty data-management-muted">
        Nothing compared yet. "Drift" asks whether that environment still matches this model.
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className={`card px-6 py-4 ${
        drift.same ? 'border-l-4 border-l-green-500' : 'border-l-4 border-l-amber-500'}`}>
        <div className="text-sm font-medium text-gray-900 dark:text-gray-100 flex items-center
          gap-2">
          {drift.same ? <Check className="w-4 h-4 text-green-600 dark:text-green-400" />
            : <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
          {drift.message}
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {drift.against} / {drift.schema} · read {drift.takenAt}
        </div>
      </div>
      {(drift.findings || []).map((f, i) => {
        const style = VERDICT_STYLE[f.verdict] || VERDICT_STYLE.DIFFERENT;
        return (
          <div key={i} className={`card border-l-4 ${style.accent} px-6 py-4`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`badge ${style.badge}`}>{style.label}</span>
              <span className="badge badge-neutral">{f.kind}</span>
              <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {f.name}
              </span>
              {f.verdict === 'UNCLAIMED' && (
                <button onClick={() => onAcknowledge(f)} className="ml-auto btn-outline btn-sm">
                  It is allowed to be there
                </button>
              )}
            </div>
            {f.verdict === 'DIFFERENT' && (
              <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-gray-500 dark:text-gray-400 mb-1 font-medium
 text-[11px]">Model wants</div>
                  <pre className="bg-gray-50 dark:bg-gray-900/50 border border-gray-200
                    dark:border-gray-700 rounded-md p-3 whitespace-pre-wrap break-all
                    text-gray-800 dark:text-gray-200">{f.here}</pre>
                </div>
                <div>
                  <div className="text-gray-500 dark:text-gray-400 mb-1 font-medium
 text-[11px]">There it is</div>
                  <pre className="bg-gray-50 dark:bg-gray-900/50 border border-gray-200
                    dark:border-gray-700 rounded-md p-3 whitespace-pre-wrap break-all
                    text-gray-800 dark:text-gray-200">{f.there}</pre>
                </div>
              </div>
            )}
            {f.verdict !== 'DIFFERENT' && (
              <pre className="mt-3 text-xs bg-gray-50 dark:bg-gray-900/50 border
                border-gray-200 dark:border-gray-700 rounded-md p-3 whitespace-pre-wrap
                break-all text-gray-800 dark:text-gray-200">
                {f.here || f.there}
              </pre>
            )}
          </div>
        );
      })}
    </div>
  );
}
