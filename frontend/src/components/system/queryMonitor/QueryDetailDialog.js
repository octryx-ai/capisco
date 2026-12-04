import React from 'react';
import { Database, Lightbulb, Play, X, Zap } from 'lucide-react';
import { DialogShell } from '../../ui';
import { AdvicePanel } from './QueryAdvicePanel';
import { duration } from './queryMonitorCells';

/** One recorded query with its values, plus plan, advice and re-run actions. */
export default function QueryDetailDialog({ detail, advice, result, onClose, onPlan, onAdvise, onRerun, onAdopt, onCloseAdvice, t }) {
  return (
    <DialogShell onClose={onClose} width="48rem" labelledBy="querymonitor-dialog-title">
      <div className="p-6">
        <div className="flex justify-between items-start mb-4">
          <div>
            <h2 id="querymonitor-dialog-title" className="text-base font-semibold flex items-center gap-2" style={{ color: 'var(--apb-heading)' }}>
              <Database size={16} />
              {detail.datasourceName || `#${detail.datasourceId}`}
              <span className="text-gray-500 dark:text-gray-400 font-normal">· {duration(detail.durationMs)}</span>
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {detail.origin}
              {detail.originDetail ? ` · ${detail.originDetail}` : ''}
              {detail.username ? ` · ${detail.username}` : ''}
            </p>
          </div>
          <button type="button" className="cx-btn cx-btn--icon" aria-label={t('queryMonitor.dismiss', { defaultValue: 'Dismiss' })} onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <label className="block data-management-kpi__label mb-1">{t('queryMonitor.query', { defaultValue: 'Query' })}</label>
        <pre className="data-management-codeblock">{detail.sql}</pre>

        {detail.params && detail.params.length > 0 && (
          <>
            <label className="block data-management-kpi__label mt-3 mb-1">
              {t('queryMonitor.params', { defaultValue: 'Values' })}
              <span className="ml-1 font-normal text-gray-500 dark:text-gray-400">
                {t('queryMonitor.paramsHint', {
                  defaultValue: 'kept separate from the text - that is what makes it reproducible'
                })}
              </span>
            </label>
            <pre className="data-management-codeblock">{JSON.stringify(detail.params, null, 2)}</pre>
          </>
        )}

        {detail.errorMessage && <div className="mt-3 data-management-notice data-management-notice--error">{detail.errorMessage}</div>}

        <div className="flex gap-2 mt-4">
          <button onClick={() => onPlan(detail.id)} className="cx-btn">
            <Zap size={13} />
            {t('queryMonitor.explain', { defaultValue: 'Execution plan' })}
          </button>
          <button onClick={() => onAdvise(detail.id, false)} className="cx-btn">
            <Lightbulb size={13} />
            {t('queryMonitor.advise', { defaultValue: 'What would help' })}
          </button>
          <button onClick={() => onRerun(detail.id)} className="cx-btn cx-btn--primary">
            <Play size={13} />
            {t('queryMonitor.rerun', { defaultValue: 'Run again' })}
          </button>
          <span className="text-xs text-gray-500 dark:text-gray-400 self-center">
            {t('queryMonitor.readOnlyHint', { defaultValue: 'Read queries only - nothing is changed' })}
          </span>
        </div>

        {advice && <AdvicePanel advice={advice} onMeasure={() => onAdvise(detail.id, true)} onAdopt={onAdopt} onClose={onCloseAdvice} t={t} />}

        {result && (
          <div className="mt-4 border-t border-gray-200 pt-4">
            {result.isRunning && <p className="text-sm text-gray-500 dark:text-gray-400">{t('queryMonitor.working', { defaultValue: 'Working...' })}</p>}
            {!result.isRunning && !result.ok && <div className="data-management-notice data-management-notice--error">{result.error}</div>}
            {!result.isRunning && result.ok && result.art === 'plan' && (
              <>
                {result.engine && (
                  <span className="cx-badge cx-badge--sm" style={{ marginBottom: 6 }} title={t('queryMonitor.engine', { defaultValue: 'Database engine' })}>
                    {result.engine}
                  </span>
                )}
                <pre className="bg-gray-900 text-gray-100 rounded p-3 text-xs overflow-x-auto" style={{ whiteSpace: 'pre' }}>
                  {(result.plan || []).join('\n')}
                </pre>
              </>
            )}
            {!result.isRunning && result.ok && result.art === 'rerun' && (
              <div className="text-sm">
                <p className="mb-2">
                  {t('queryMonitor.rerunResult', { defaultValue: 'Ran in' })} <strong>{duration(result.durationMs)}</strong>
                  {result.previousDurationMs != null && (
                    <span className="text-gray-500 dark:text-gray-400">
                      {' '}
                      ({t('queryMonitor.before', { defaultValue: 'before' })} {duration(result.previousDurationMs)})
                    </span>
                  )}
                  {' · '}
                  {result.rowCount} {t('queryMonitor.rows', { defaultValue: 'Rows' })}
                </p>
                {result.sample && result.sample.length > 0 && <pre className="data-management-codeblock">{JSON.stringify(result.sample, null, 2)}</pre>}
              </div>
            )}
          </div>
        )}
      </div>
    </DialogShell>
  );
}
