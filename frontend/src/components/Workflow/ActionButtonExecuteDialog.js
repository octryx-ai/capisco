import React from 'react';
import { Play, X } from 'lucide-react';
import { DialogShell } from '../ui';
import { COLORS } from './actionButtonsModel';

/** Asks for the input fields of a button's template, or for confirmation, before a run. */
const ActionButtonExecuteDialog = ({ executing, executeInput, setExecuteInput, running, onClose, onRun, translate }) => (
  <DialogShell onClose={onClose} width="28rem" labelledBy="actionbuttons-dialog-title">
    <div className="p-6">
        <div className="flex items-center justify-between mb-3">
          <h2 id="actionbuttons-dialog-title" className="text-base font-semibold text-gray-900">{executing.label}</h2>
          <button onClick={onClose} className="btn-icon">
            <X size={18} />
          </button>
        </div>
        {executing.description && (
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">{executing.description}</p>
        )}
        {Object.keys(executeInput).length > 0 && (
          <div className="space-y-3 mb-4">
            {Object.entries(executeInput).map(([key, value]) => (
              <div key={key}>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">{key}</label>
                <input
                  type="text"
                  value={typeof value === 'object' ? JSON.stringify(value) : String(value ?? '')}
                  onChange={(e) => {
                    let parsed = e.target.value;
                    try { parsed = JSON.parse(e.target.value); } catch (err) { /* keep string */ }
                    setExecuteInput((prev) => ({ ...prev, [key]: parsed }));
                  }}
                  className="input w-full"
                />
              </div>
            ))}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="btn-secondary btn-sm"
          >
            {translate('actions.cancel', 'Cancel')}
          </button>
          <button
            onClick={() => onRun(executing, executeInput)}
            disabled={running}
            className={`flex items-center px-4 py-1.5 text-sm rounded text-white disabled:opacity-50 ${COLORS[executing.color] || COLORS.blue}`}
          >
            <Play size={14} className="mr-1.5" />
            {running
              ? translate('componentProps.workflow.actions.running', 'Running...')
              : translate('componentProps.workflow.actions.run', 'Run')}
          </button>
        </div>
    </div>
  </DialogShell>
);

export default ActionButtonExecuteDialog;
