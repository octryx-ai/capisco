import React from 'react';
import { CheckCircle2, XCircle, Clock, X } from 'lucide-react';

/** Outcome panel of the last action button run; renders nothing without a result. */
const ActionButtonResult = ({ result, onClose, translate }) => {
  if (!result) return null;
  const { data } = result;
  const isPaused = data.status === 'paused';
  const isSuccess = data.success && !isPaused;
  return (
    <div className="mt-4 bg-white dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {isPaused ? (
            <Clock size={18} className="text-yellow-600" />
          ) : isSuccess ? (
            <CheckCircle2 size={18} className="text-green-600" />
          ) : (
            <XCircle size={18} className="text-red-600" />
          )}
          <h3 className="font-medium text-gray-800 dark:text-gray-100">
            {result.button.label}:{' '}
            {isPaused
              ? translate('componentProps.workflow.actions.status.paused', 'Paused (waiting)')
              : isSuccess
                ? translate('componentProps.workflow.actions.status.completed', 'Completed')
                : translate('componentProps.workflow.actions.status.failed', 'Failed')}
          </h3>
        </div>
        <button onClick={onClose} className="btn-icon">
          <X size={16} />
        </button>
      </div>
      {isPaused && (
        <p className="text-sm text-gray-600 dark:text-gray-300 mt-2">
          {data.pauseReason === 'approval'
            ? translate('componentProps.workflow.actions.pausedApproval', 'The workflow is waiting for an approval.')
            : translate('componentProps.workflow.actions.pausedTimer', 'The workflow is scheduled and will continue automatically.')}
        </p>
      )}
      {data.error && <p className="text-sm text-red-600 mt-2">{data.error}</p>}
      {(data.response !== undefined || data.output !== undefined) && (
        <pre
          className="mt-3 text-xs bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded p-3 overflow-auto max-h-64 text-gray-800
          dark:text-gray-200"
        >
          {JSON.stringify(data.response !== undefined ? data.response : data.output, null, 2)}
        </pre>
      )}
    </div>
  );
};

export default ActionButtonResult;
