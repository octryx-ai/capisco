import React from 'react';
import { useTranslation } from 'react-i18next';
import { DialogShell } from '../../ui';

// Create a page: name, target application and how the page starts (empty or from templates).
const CreatePageDialog = ({
  newPageName, setNewPageName, createPageFor, setCreatePageFor, startWith, setStartWith, applications, onCreate
}) => {
  const { t } = useTranslation();
  return (
    <DialogShell onClose={() => setCreatePageFor(null)} width="28rem" labelledBy="appbuilderpages-dialog-title">
      <div className="p-6">
        <h2 id="appbuilderpages-dialog-title" className="text-base font-semibold text-gray-900 mb-4">
          {t('builder.createPage', { defaultValue: 'Create page' })}
        </h2>
        <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
          {t('builder.colName', { defaultValue: 'Name' })}
        </label>
        <input
          autoFocus
          value={newPageName}
          onChange={(e) => setNewPageName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') onCreate(); }}
          className="input w-full mb-3"
        />
        <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
          {t('builder.assignApp', { defaultValue: 'Assign to application' })}
        </label>
        <select
          value={createPageFor === 'none' ? '' : createPageFor}
          onChange={(e) => setCreatePageFor(e.target.value ? Number(e.target.value) : 'none')}
          className="input w-full mb-4"
        >
          <option value="">{t('builder.noApplication', { defaultValue: 'No application' })}</option>
          {applications.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
        <fieldset className="mb-4">
          <legend className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
            {t('builder.startWith', { defaultValue: 'Start with' })}
          </legend>
          {[
            ['empty', t('builder.startEmpty', { defaultValue: 'Empty page' })],
            ['templates', t('builder.startTemplates', { defaultValue: 'Templates (key figures, trend, top 10 …)' })]
          ].map(([value, label]) => (
            <label key={value} className="flex items-center gap-2 text-sm py-0.5 cursor-pointer">
              <input type="radio" name="apb-start-with" value={value} checked={startWith === value} onChange={() => setStartWith(value)} />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        <div className="flex justify-end gap-2">
          <button onClick={() => setCreatePageFor(null)}
                  className="btn-secondary">
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button onClick={onCreate} className="btn-primary text-sm">
            {t('builder.createPage', { defaultValue: 'Create page' })}
          </button>
        </div>
      </div>
    </DialogShell>
  );
};

export default CreatePageDialog;
