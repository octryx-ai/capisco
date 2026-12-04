import React from 'react';
import { AlertTriangle, Boxes, Info, Loader2, Play, Save, Undo2 } from 'lucide-react';
import { CLASS_STYLE, IMPACT_KIND, REVERSE_STYLE } from './schemaModelStyles';

/** A plan against one environment: what it would break, the way back, and each step with its cost. */
export default function PlanView({ plan, busy, onPlan, onStore, onApply }) {
  if (!plan) {
    return (
      <div className="cx-table-card data-management-empty data-management-muted">
        Nothing planned yet. "What would it take" reads the environment and works out the steps.
      </div>
    );
  }
  const refused = (plan.steps || []).filter(s => s.action === 'REFUSED');
  return (
    <div className="space-y-4">
      <div className="cx-table-card px-4 py-3 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {plan.message}
          </div>
          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            against {plan.dataSource} / {plan.schema} · search_path {plan.searchPath}
          </div>
        </div>
        <button onClick={() => onPlan(!plan.includeDrops)} className="btn-outline btn-sm">
          {plan.includeDrops ? 'Without removals' : 'Include removals'}
        </button>
        {!plan.stored && plan.stepCount > 0 && (
          <button onClick={onStore} disabled={busy === 'store'} className="btn-outline btn-sm">
            {busy === 'store' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              : <Save className="w-4 h-4 mr-1.5" />} Keep this plan
          </button>
        )}
        {plan.stored && refused.length === 0 && (
          <button onClick={() => onApply(plan.stored, plan.steps)} disabled={busy === 'apply'}
            className="btn-danger btn-sm">
            {busy === 'apply' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              : <Play className="w-4 h-4 mr-1.5" />} Apply
          </button>
        )}
      </div>

      {plan.impact?.length > 0 && (
        <div className="card border-l-4 border-l-red-500 overflow-hidden">
          <div className="px-6 py-3 border-b border-gray-200 dark:border-gray-700
            bg-red-50 dark:bg-red-900/20 flex items-center gap-2">
            <Boxes className="w-4 h-4 text-red-700 dark:text-red-300 shrink-0" />
            <span className="text-sm font-semibold text-red-900 dark:text-red-200">
              {plan.impactReading}
            </span>
          </div>
          <ul className="divide-y divide-gray-100 dark:divide-gray-700/60">
            {plan.impact.map((i, n) => {
              const kind = IMPACT_KIND[i.kind] || IMPACT_KIND.DATASET;
              const Icon = kind.icon;
              return (
                <li key={n} className="px-6 py-3 flex items-start gap-3">
                  {/*
                    * The chain is shown by indenting each step of it: data
                    * source → dataset → query → page. Somebody reading this is
                    * asking "where would I feel it", and a flat list of names
                    * makes them reconstruct the path themselves.
                    */}
                  <span className="shrink-0" style={{ width: kind.indent }} aria-hidden="true" />
                  <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${kind.tone}`} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-gray-900 dark:text-gray-100
                      flex flex-wrap items-center gap-2">
                      <span className="text-xs
 text-gray-500 dark:text-gray-400">{kind.label}</span>
                      {i.name}
                      <span className={`badge ${
                        i.finding === 'BREAKS' ? 'badge-danger' : 'badge-warning'}`}>
                        {i.finding === 'BREAKS' ? 'stops working' : 'check it'}
                      </span>
                      <span className="font-mono text-xs text-gray-500 dark:text-gray-400">
                        {i.object}
                      </span>
                    </div>
                    <div className="text-xs text-gray-600 dark:text-gray-300 mt-1">
                      {i.reading}
                    </div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      via {i.via} · from step: {i.step}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {plan.reverse?.stepCount > 0 && (
        <div className={`card border-l-4 overflow-hidden ${
          plan.reverse.complete ? 'border-l-green-500' : 'border-l-amber-500'}`}>
          <div className={`px-6 py-3 border-b border-gray-200 dark:border-gray-700
            flex items-start gap-2 ${
            plan.reverse.complete ? 'bg-green-50 dark:bg-green-900/20'
              : 'bg-amber-50 dark:bg-amber-900/20'}`}>
            <Undo2 className={`w-4 h-4 mt-0.5 shrink-0 ${
              plan.reverse.complete ? 'text-green-700 dark:text-green-300'
                : 'text-amber-700 dark:text-amber-300'}`} />
            <div className="min-w-0">
              <div className={`text-sm font-semibold ${
                plan.reverse.complete ? 'text-green-900 dark:text-green-200'
                  : 'text-amber-900 dark:text-amber-200'}`}>
                {plan.reverse.message}
              </div>
              <div className="text-xs text-gray-600 dark:text-gray-300 mt-1">
                Worth reading before applying, not after - the way back has to be described
                from the state that exists now.
              </div>
            </div>
          </div>
          <ul className="divide-y divide-gray-100 dark:divide-gray-700/60">
            {plan.reverse.steps.map((r, i) => {
              const style = REVERSE_STYLE[r.verdict] || REVERSE_STYLE.NO_WAY_BACK;
              return (
                <li key={i} className="px-6 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`badge ${style.badge}`}>{style.label}</span>
                    <span className="text-sm text-gray-900 dark:text-gray-100">{r.undoes}</span>
                  </div>
                  <div className="text-xs text-gray-600 dark:text-gray-300 mt-1">{r.reading}</div>
                  {r.loses && (
                    <div className="text-xs text-red-700 dark:text-red-300 mt-1 font-medium">
                      Does not come back: {r.loses}
                    </div>
                  )}
                  {r.statements?.length > 0 && (
                    <pre className="text-[11px] bg-gray-900 text-gray-100 rounded-md p-2 mt-2
                      overflow-x-auto whitespace-pre-wrap break-all">
                      {r.statements.join('\n')}
                    </pre>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {plan.notes?.map((note, i) => (
        <div key={i} className="text-sm px-4 py-3 rounded-md border border-gray-200
          dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 text-gray-700 dark:text-gray-300
          flex items-start gap-3">
          <Info className="w-4 h-4 mt-0.5 shrink-0" /> {note}
        </div>
      ))}

      {(plan.steps || []).map(step => {
        const style = CLASS_STYLE[step.classification] || CLASS_STYLE.INSTANT;
        return (
          <div key={step.ordinal} className={`card border-l-4 ${style.accent} overflow-hidden`}>
            <div className="px-6 py-3 flex flex-wrap items-center gap-3 border-b
              border-gray-200 dark:border-gray-700">
              <span className="text-xs font-mono text-gray-500 dark:text-gray-400 tabular-nums
                w-6 shrink-0">{String(step.ordinal).padStart(2, '0')}</span>
              <span className={`badge ${style.badge}`}>{style.label}</span>
              <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {step.description}
              </span>
              {step.destructive && (
                <span className="ml-auto badge badge-danger">
                  confirm by typing “{step.confirmBy}”
                </span>
              )}
            </div>
            <div className="px-6 py-4 space-y-2">
              <div className="text-xs text-gray-700 dark:text-gray-300">{step.cost}</div>
              {step.statements?.map((sql, i) => (
                <pre key={i} className="text-[11px] leading-relaxed bg-gray-900 text-gray-100
                  rounded-md p-3 overflow-x-auto whitespace-pre-wrap break-all">{sql}</pre>
              ))}
              {step.warnings?.map((w, i) => (
                <div key={i} className="text-xs text-amber-800 dark:text-amber-300
                  flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {w}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
