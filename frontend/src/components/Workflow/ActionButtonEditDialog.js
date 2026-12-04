import React from 'react';
import { X } from 'lucide-react';
import { DialogShell } from '../ui';
import ActionButtonIcon from './ActionButtonIcon';
import { ICONS, COLORS } from './actionButtonsModel';

/** Admin dialog to create or edit an action button. */
const ActionButtonEditDialog = ({ editForm, setEditForm, workflows, onClose, onSave, translate }) => (
  <DialogShell onClose={onClose} width="32rem" labelledBy="actionbuttons-dialog-title-2">
    <div className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 id="actionbuttons-dialog-title-2" className="text-base font-semibold text-gray-900">
            {editForm.id
              ? translate('componentProps.workflow.actions.edit', 'Edit action button')
              : translate('componentProps.workflow.actions.new', 'New button')}
          </h2>
          <button onClick={onClose} className="btn-icon">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                {translate('componentProps.workflow.actions.form.name', 'Technical name')} *
              </label>
              <input
                type="text"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="input w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                {translate('componentProps.workflow.actions.form.label', 'Label')} *
              </label>
              <input
                type="text"
                value={editForm.label}
                onChange={(e) => setEditForm({ ...editForm, label: e.target.value })}
                className="input w-full"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
              {translate('componentProps.workflow.actions.form.description', 'Description')}
            </label>
            <input
              type="text"
              value={editForm.description || ''}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
              className="input w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
              {translate('componentProps.workflow.actions.form.workflow', 'Workflow')} *
            </label>
            <select
              value={editForm.workflowId}
              onChange={(e) => setEditForm({ ...editForm, workflowId: e.target.value })}
              className="input w-full"
            >
              <option value="">{translate('componentProps.workflow.actions.form.selectWorkflow', 'Select workflow...')}</option>
              {workflows.map((wf) => (
                <option key={wf.id} value={wf.id}>{wf.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                {translate('componentProps.workflow.actions.form.icon', 'Icon')}
              </label>
              <div className="flex gap-2 flex-wrap">
                {Object.keys(ICONS).map((name) => (
                  <button
                    key={name}
                    onClick={() => setEditForm({ ...editForm, icon: name })}
                    className={`p-2 rounded border ${
                      editForm.icon === name
                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30 text-blue-600'
                        : 'border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    <ActionButtonIcon name={name} size={14} />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                {translate('componentProps.workflow.actions.form.color', 'Color')}
              </label>
              <div className="flex gap-2 flex-wrap">
                {Object.keys(COLORS).map((name) => (
                  <button
                    key={name}
                    onClick={() => setEditForm({ ...editForm, color: name })}
                    className={`w-7 h-7 rounded-full ${COLORS[name].split(' ')[0]} ${
                      editForm.color === name ? 'ring-2 ring-offset-2 ring-blue-500' : ''
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
              {translate('componentProps.workflow.actions.form.template', 'Input template (JSON object; keys become form fields)')}
            </label>
            <textarea
              value={editForm.inputTemplate || ''}
              onChange={(e) => setEditForm({ ...editForm, inputTemplate: e.target.value })}
              rows={4}
              placeholder='{"customerId": "", "amount": 0}'
              className="input w-full font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
              {translate('componentProps.workflow.actions.form.roles', 'Allowed roles (comma separated; empty = all)')}
            </label>
            <input
              type="text"
              value={editForm.allowedRoles || ''}
              onChange={(e) => setEditForm({ ...editForm, allowedRoles: e.target.value })}
              placeholder="ADMIN, USER"
              className="input w-full"
            />
          </div>

          <div className="flex gap-4">
            <label className="flex items-center text-sm text-gray-700 dark:text-gray-200">
              <input
                type="checkbox"
                checked={editForm.enabled}
                onChange={(e) => setEditForm({ ...editForm, enabled: e.target.checked })}
                className="mr-2"
              />
              {translate('componentProps.workflow.actions.form.enabled', 'Enabled')}
            </label>
            <label className="flex items-center text-sm text-gray-700 dark:text-gray-200">
              <input
                type="checkbox"
                checked={editForm.requiresConfirmation}
                onChange={(e) => setEditForm({ ...editForm, requiresConfirmation: e.target.checked })}
                className="mr-2"
              />
              {translate('componentProps.workflow.actions.form.confirm', 'Confirm before run')}
            </label>
            <label className="flex items-center text-sm text-gray-700 dark:text-gray-200">
              <input
                type="checkbox"
                checked={editForm.executeDraft}
                onChange={(e) => setEditForm({ ...editForm, executeDraft: e.target.checked })}
                className="mr-2"
              />
              {translate('componentProps.workflow.actions.form.draft', 'Run draft version')}
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-6">
          <button
            onClick={onClose}
            className="btn-secondary btn-sm"
          >
            {translate('actions.cancel', 'Cancel')}
          </button>
          <button
            onClick={onSave}
            className="btn-primary btn-sm"
          >
            {translate('actions.save', 'Save')}
          </button>
        </div>
    </div>
  </DialogShell>
);

export default ActionButtonEditDialog;
