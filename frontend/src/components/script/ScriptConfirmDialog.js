import React from 'react';
import { DialogShell } from '../ui';

/** The delete confirmation of the script screens; `confirmDialog` holds title, message and onConfirm. */
const ScriptConfirmDialog = ({ confirmDialog, setConfirmDialog, translate, titleId, icon }) => (
  <DialogShell onClose={() => setConfirmDialog({ ...confirmDialog, isOpen: false })} width="24rem" labelledBy={titleId} role="alertdialog">
    <div className="p-6">
      <div className="flex items-center gap-2 mb-3">
        {icon}
        <h2 id={titleId} className="text-base font-semibold text-gray-900 dark:text-gray-100">{confirmDialog.title}</h2>
      </div>
      <p className="mb-4 text-gray-600 dark:text-gray-300 text-sm">{confirmDialog.message}</p>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => setConfirmDialog({ ...confirmDialog, isOpen: false })}
        >
          {translate('componentProps.common.cancel', 'Cancel')}
        </button>
        <button
          type="button"
          className="btn-danger btn-sm"
          onClick={() => {
            confirmDialog.onConfirm();
            setConfirmDialog({ ...confirmDialog, isOpen: false });
          }}
        >
          {translate('componentProps.common.delete', 'Delete')}
        </button>
      </div>
    </div>
  </DialogShell>
);

export default ScriptConfirmDialog;
