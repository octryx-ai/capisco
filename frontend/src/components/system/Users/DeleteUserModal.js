import React from 'react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { CxDialog } from '../../ui/CxDialog';

const DeleteUserModal = ({ show, onClose, onSubmit, currentUser, error }) => {
  const { translate } = useDynamicTranslation();

  if (!show || !currentUser) return null;

  return (
    <CxDialog
      onClose={onClose}
      size="sm"
      role="alertdialog"
      titleId="deleteusermodal-dialog-title"
      title={translate('componentProps.user.form.deleteuser.titel', 'Delete User')}
      closeLabel={translate('close', 'Close')}
      error={error}
      footer={(
        <>
          <button type="button" onClick={onClose} className="cx-btn">
            {translate('cancelbutton', 'Cancel')}
          </button>
          <button type="button" onClick={onSubmit} className="cx-btn cx-btn--danger">
            {translate('deletebutton', 'Delete')}
          </button>
        </>
      )}
    >
      <p className="cx-dlg-text">
        {translate('componentProps.user.form.deleteuser.subtitel', 'Are you sure you want to delete this user? This action cannot be undone.')}
      </p>
      <dl className="cx-dlg-kv">
        <dt>{translate('componentProps.user.form.username', 'Username')}</dt>
        <dd>{currentUser.username}</dd>
        <dt>{translate('componentProps.user.form.email', 'Email')}</dt>
        <dd>{currentUser.email}</dd>
      </dl>
    </CxDialog>
  );
};

export default DeleteUserModal;
