import React from 'react';

export default function DeadlineNodePanel({ ctx }) {
  const { calendarList, handleNodeChange, selectedNode, t } = ctx;
  return (
    <>
      <p className="text-xs text-gray-600 bg-blue-50 border border-blue-200 rounded p-2">
        {t('app.workflow.deadlineNodeHint', {
          defaultValue: 'Counts in WORKING DAYS. Public holidays and weekends live in the business calendar, not here.'
        })}
      </p>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.businessCalendar', { defaultValue: 'Business calendar' })}</label>
        <select
          value={selectedNode.data.configuration?.calendar || ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, calendar: e.target.value }
            })
          }
          className="input w-full"
        >
          <option value="">(the single active calendar)</option>
          {calendarList.map(k => (
            <option key={k.id} value={k.name}>
              {k.name}
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {t('app.workflow.calendarHint', { defaultValue: 'With more than one calendar, one has to be chosen.' })}
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.whatToCompute', { defaultValue: 'What should be computed?' })}</label>
        <select
          value={selectedNode.data.configuration?.operation || 'DEADLINE'}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, operation: e.target.value }
            })
          }
          className="input w-full"
        >
          <option value="DEADLINE">{t('app.workflow.computeDeadline', { defaultValue: 'Compute a deadline (N working days from a point in time)' })}</option>
          <option value="BETWEEN">{t('app.workflow.workingDaysBetween', { defaultValue: 'Working days between two points in time' })}</option>
          <option value="IS_OVERDUE">{t('app.workflow.isOverdue', { defaultValue: 'Has a deadline passed?' })}</option>
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">From</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.from ?? ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, from: e.target.value }
            })
          }
          placeholder={t('app.workflow.emptyMeansNow', { defaultValue: 'empty = now' })}
          className="input w-full"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {t('app.workflow.pointInTimeHint', { defaultValue: 'A point in time or a date, a placeholder is allowed.' })}
        </p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.workingDays', { defaultValue: 'Working days' })}</label>
        <input
          type="number"
          value={selectedNode.data.configuration?.workingDays ?? ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, workingDays: e.target.value }
            })
          }
          placeholder="2"
          className="input w-full"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('app.workflow.onlyForCompute', { defaultValue: 'Only for "compute a deadline".' })}</p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.untilLabel', { defaultValue: 'Until' })}</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.to ?? ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, to: e.target.value }
            })
          }
          placeholder="${...}"
          className="input w-full"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {t('app.workflow.onlyForBetween', { defaultValue: 'Only for "working days between".' })}
        </p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.deadlineToCheck', { defaultValue: 'Deadline to check' })}</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.deadline ?? ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, deadline: e.target.value }
            })
          }
          placeholder="${deadline.deadlineIso}"
          className="input w-full"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('app.workflow.onlyForOverdue', { defaultValue: 'Only for "has it passed".' })}</p>
      </div>
    </>
  );
}
