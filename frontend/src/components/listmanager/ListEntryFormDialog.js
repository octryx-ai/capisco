import React from 'react';
import { listManagementService } from '../../services/listManagementService';
import { DialogShell } from '../ui';
import ListEntryField from './ListEntryField';

/** Add/edit dialog for one list entry: validity dates, status and the list's custom fields. */
const ListEntryFormDialog = ({
  formData, setFormData, columns, validationErrors, editingEntry, onFieldChange, onSave, onClose
}) => {
  const entryStatusOptions = listManagementService.getEntryStatusOptions();
  return (
    <DialogShell onClose={() => onClose()} width="48rem" labelledBy="listentrymanager-dialog-title">
      <div className="p-6">
        <h2 id="listentrymanager-dialog-title" className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-4">
          {editingEntry ? 'Edit Entry' : 'Add New Entry'}
        </h2>
        <form onSubmit={onSave} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                From Date
              </label>
              <input
                type="date"
                value={formData.fromDate}
                onChange={(e) => setFormData({ ...formData, fromDate: e.target.value })}
                className="input input-sm w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                To Date
              </label>
              <input
                type="date"
                value={formData.toDate}
                onChange={(e) => setFormData({ ...formData, toDate: e.target.value })}
                className="input input-sm w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Status
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="input input-sm w-full"
              >
                {entryStatusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {columns.length > 0 && (
            <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--apb-border)' }}>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-700 dark:text-gray-300">
                Custom Fields
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {columns.map((column) => (
                  <div key={column.id}>
                    <ListEntryField
                      column={column}
                      value={formData.values[column.columnName] || column.defaultValue || ''}
                      error={validationErrors[column.columnName]}
                      onChange={(value) => onFieldChange(column, value)}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--apb-border)' }}>
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary btn-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary btn-sm"
            >
              {editingEntry ? 'Update' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </DialogShell>
  );
};

export default ListEntryFormDialog;
