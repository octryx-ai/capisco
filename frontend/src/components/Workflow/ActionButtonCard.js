import React from 'react';
import { Play, Pencil, Trash2 } from 'lucide-react';
import ActionButtonIcon from './ActionButtonIcon';
import { COLORS } from './actionButtonsModel';

/** One action button tile with its run control and, in manage mode, edit and delete. */
const ActionButtonCard = ({ button, manageMode, isAdmin, running, onRun, onEdit, onDelete, translate }) => (
  <div
    className="bg-white dark:bg-gray-800 rounded-md border border-gray-200 dark:border-gray-700 p-4 flex flex-col"
  >
    <div className="flex items-center gap-2 mb-1">
      <span className={`p-2 rounded text-white ${(COLORS[button.color] || COLORS.blue).split(' ')[0]}`}>
        <ActionButtonIcon name={button.icon} />
      </span>
      <div className="min-w-0">
        <h3 className="font-medium text-gray-800 dark:text-gray-100 truncate">{button.label}</h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
          {translate('componentProps.workflow.approvals.workflow', 'Workflow')} #{button.workflowId}
          {button.executeDraft && ' (Draft)'}
          {manageMode && !button.enabled && ' — ' + translate('componentProps.workflow.actions.disabled', 'disabled')}
        </p>
      </div>
    </div>
    {button.description && (
      <p className="text-sm text-gray-600 dark:text-gray-300 mb-3 line-clamp-2">{button.description}</p>
    )}
    <div className="mt-auto flex gap-2">
      <button
        onClick={() => onRun(button)}
        disabled={running || !button.enabled}
        className={`flex-1 flex items-center justify-center px-3 py-2 rounded text-white text-sm disabled:opacity-50 ${COLORS[button.color] || COLORS.blue}`}
      >
        <Play size={14} className="mr-1.5" />
        {translate('componentProps.workflow.actions.run', 'Run')}
      </button>
      {manageMode && isAdmin && (
        <>
          <button
            onClick={() => onEdit(button)}
            className="btn-secondary"
          >
            <Pencil size={14} />
          </button>
          <button
            onClick={() => onDelete(button)}
            className="btn-secondary dark:hover:bg-red-900/20"
          >
            <Trash2 size={14} />
          </button>
        </>
      )}
    </div>
    {manageMode && (
      <p className="text-xs text-gray-500 mt-2">
        {translate('componentProps.workflow.actions.executions', 'Executions')}: {button.executionCount}
      </p>
    )}
  </div>
);

export default ActionButtonCard;
