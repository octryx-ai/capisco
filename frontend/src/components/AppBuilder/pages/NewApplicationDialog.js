import React from 'react';
import { useTranslation } from 'react-i18next';
import { DialogShell } from '../../ui';

// Create an application with name, description and color; the rest is maintained under System.
const NewApplicationDialog = ({ form, setForm, onClose, onCreate }) => {
  const { t } = useTranslation();
  return (
    <DialogShell onClose={onClose} width="28rem" labelledBy="appbuilderpages-dialog-title-2">
      <div className="p-6">
        <h2 id="appbuilderpages-dialog-title-2" className="text-base font-semibold text-gray-900 mb-4">
          {t('builder.newApplication', { defaultValue: 'New application' })}
        </h2>
        <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
          {t('builder.colName', { defaultValue: 'Name' })}
        </label>
        <input
          autoFocus
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="input w-full mb-3"
        />
        <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
          {t('builder.appDescription', { defaultValue: 'Description' })}
        </label>
        <input
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          className="input w-full mb-3"
        />
        <div className="flex items-center gap-3 mb-4">
          <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
            {t('builder.appColor', { defaultValue: 'Color' })}
          </label>
          <input
            type="color"
            value={form.color}
            onChange={(e) => setForm({ ...form, color: e.target.value })}
            className="h-8 w-12 border border-gray-300 rounded"
          />
          <span className="text-xs text-gray-500">
            {t('builder.appMoreSettings', { defaultValue: 'Icon, roles and menu sections: System → Applications.' })}
          </span>
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={onClose}
                  className="btn-secondary">
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button onClick={onCreate} disabled={!form.name.trim()} className="btn-primary text-sm disabled:opacity-50">
            {t('builder.createApplication', { defaultValue: 'Create application' })}
          </button>
        </div>
      </div>
    </DialogShell>
  );
};

export default NewApplicationDialog;
