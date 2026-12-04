import React from 'react';
import { useTranslation } from 'react-i18next';
import { DialogShell } from '../ui';

/** Create/edit dialog for a list definition, including its matching configuration. */
const ListDefinitionFormDialog = ({ formData, setFormData, editingDefinition, onSave, onClose }) => {
  const { t } = useTranslation();
  return (
    <DialogShell onClose={() => onClose()} width="48rem" labelledBy="listdefinitionmanager-dialog-title">
      <div className="p-6">
        <h2 id="listdefinitionmanager-dialog-title" className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-4">
          {editingDefinition ? 'Edit List Definition' : 'Create New List Definition'}
        </h2>
        <form onSubmit={onSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
              Name *
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="input input-sm w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="input w-full text-sm"
            />
          </div>

          {/* Output Configuration Section */}
          <div
            className="p-4 rounded border space-y-3"
            style={{ background: 'var(--apb-surface-sunken)', borderColor: 'var(--apb-border)' }}
          >
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-700 dark:text-gray-300">
                List Matching Configuration
              </h4>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Configure how this list behaves when used for external data matching.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('lists.outputTag', { defaultValue: 'Output tag' })}
                </label>
                <input
                  type="text"
                  value={formData.outputTag}
                  onChange={(e) => setFormData({ ...formData, outputTag: e.target.value })}
                  className="input input-sm w-full"
                  placeholder=""
                />
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  {t('lists.outputTagHint', { defaultValue: 'Tag returned when this list matches external data' })}
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Match Type
                </label>
                <select
                  value={formData.matchType}
                  onChange={(e) => setFormData({ ...formData, matchType: e.target.value })}
                  className="input input-sm w-full"
                >
                  <option value="ANY">ANY — Match if any mapped field matches</option>
                  <option value="ALL">ALL — Match only if all mapped fields match</option>
                  <option value="EXACT">EXACT — Match only if all fields match exactly</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Output Description
              </label>
              <textarea
                rows={2}
                value={formData.outputDescription}
                onChange={(e) => setFormData({ ...formData, outputDescription: e.target.value })}
                className="input w-full text-sm"
                placeholder=""
              />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Human-readable description of what a match means
              </p>
            </div>
          </div>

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
              disabled={!formData.name.trim()}
              className="btn-primary btn-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {editingDefinition ? 'Update' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </DialogShell>
  );
};

export default ListDefinitionFormDialog;
