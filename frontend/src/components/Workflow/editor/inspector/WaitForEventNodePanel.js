import React from 'react';

export default function WaitForEventNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode, t } = ctx;
  return (
    <>
      <p className="text-xs text-gray-600 bg-blue-50 border border-blue-200 rounded p-2">
        {t('app.workflow.waitForEventHint', {
          defaultValue:
            'The run stops here. It continues at the {{eventPort}} output once the event is reported, or at the {{timeoutPort}} output when the deadline passes.',
          eventPort: 'event',
          timeoutPort: 'timeout'
        })}
      </p>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.event', { defaultValue: 'Event' })}</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.eventName ?? ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, eventName: e.target.value }
            })
          }
          placeholder={t('app.workflow.eventNamePlaceholder', { defaultValue: 'e.g. order.created' })}
          className="input w-full"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {t('app.workflow.eventNameHint', { defaultValue: 'The other system reports the event under this name.' })}
        </p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.correlation', { defaultValue: 'Correlation' })}</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.correlationKey ?? ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, correlationKey: e.target.value }
            })
          }
          placeholder="${record_id}"
          className="input w-full"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {t('app.workflow.correlationKeyHint', {
            defaultValue: 'What ties the event to THIS run. Empty means: every event of that name.'
          })}
        </p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.deadlineMinutes', { defaultValue: 'Deadline in minutes' })}</label>
        <input
          type="number"
          value={selectedNode.data.configuration?.timeoutMinutes ?? ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, timeoutMinutes: e.target.value }
            })
          }
          placeholder={t('app.workflow.deadlineMinutesPlaceholder', { defaultValue: 'e.g. 60' })}
          className="input w-full"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {t('app.workflow.deadlineMinutesHint', {
            defaultValue: 'Empty = wait without limit. A fixed point in time comes from the field below.'
          })}
        </p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.deadlineAt', { defaultValue: 'Deadline point in time' })}</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.timeoutAt ?? ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, timeoutAt: e.target.value }
            })
          }
          placeholder="${deadline.deadlineIso}"
          className="input w-full"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {t('app.workflow.deadlineFromStepHint', { defaultValue: 'The result of a deadline step. It takes precedence over the minutes.' })}
        </p>
      </div>
    </>
  );
}
