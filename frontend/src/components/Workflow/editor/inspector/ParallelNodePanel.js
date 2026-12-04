import React from 'react';

export default function ParallelNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode, t } = ctx;
  return (
    <>
      <p className="text-xs text-gray-600 bg-blue-50 border border-blue-200 rounded p-2">
        {t('app.workflow.branchesHint', {
          defaultValue:
            'The branches hang off edges carrying the marker {{branchPort}}; the run continues at the {{joinPort}} output once all of them are done. Each branch works on its own copy of the variables, so they do not overwrite one another. Steps that pause (wait, approval, timer) are not possible inside a branch.',
          branchPort: 'branch',
          joinPort: 'joined'
        })}
      </p>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.workflow.atMostAtOnce', { defaultValue: 'At most at once' })}</label>
        <input
          type="number"
          value={selectedNode.data.configuration?.maxConcurrency ?? 4}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data.configuration, maxConcurrency: e.target.value }
            })
          }
          placeholder="4"
          className="input w-full"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {t('app.workflow.parallelHint', { defaultValue: 'Asking three services in parallel is sensible; three hundred brings every one of them down.' })}
        </p>
      </div>
    </>
  );
}
