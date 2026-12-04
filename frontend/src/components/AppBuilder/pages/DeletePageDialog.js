import React from 'react';
import { useTranslation } from 'react-i18next';
import { DialogShell } from '../../ui';

// Delete confirmation for a page; an own dialog because embedded browsers suppress window.confirm.
const DeletePageDialog = ({ page, onCancel, onConfirm }) => {
  const { t } = useTranslation();
  return (
    <DialogShell onClose={onCancel} width="28rem" labelledBy="appbuilderpages-dialog-title-3" role="alertdialog">
      <div className="p-6">
        <h2 id="appbuilderpages-dialog-title-3" className="text-base font-semibold text-gray-900 mb-2">
          {t('builder.deletePageTitle', { defaultValue: 'Delete page' })}
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
          {t('builder.deletePageText', { defaultValue: 'Delete "{{name}}" including all versions? This cannot be undone.', name: page.name })}
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel}
                  className="btn-secondary">
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button onClick={onConfirm}
                  className="btn-danger">
            {t('common.delete', { defaultValue: 'Delete' })}
          </button>
        </div>
      </div>
    </DialogShell>
  );
};

export default DeletePageDialog;
