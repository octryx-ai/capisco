import React from 'react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { CxDialog, CxField } from '../../ui/CxDialog';

const ResetPasswordModal = ({ show, onClose, formData, onInputChange, onSubmit, currentUser, error }) => {
  const { translate } = useDynamicTranslation();

  if (!show || !currentUser) return null;

  return (
    <CxDialog
      onClose={onClose}
      size="sm"
      titleId="resetpasswordmodal-dialog-title"
      title={translate('componentProps.user.form.resettpw', 'Reset Password')}
      closeLabel={translate('close', 'Close')}
      error={error}
      footer={(
        <>
          <button type="button" onClick={onClose} className="cx-btn">
            {translate('cancelbutton', 'Cancel')}
          </button>
          <button type="button" onClick={onSubmit} className="cx-btn cx-btn--primary">
            {translate('componentProps.user.form.buttonresetpw', 'Reset Password')}
          </button>
        </>
      )}
    >
      <p className="cx-dlg-text">
        {translate('componentProps.user.form.resetpw.subitel', 'Change the password for the following user:')}
        {' '}
        <span className="cx-dlg-strong">{currentUser.username} ({currentUser.email})</span>
      </p>
      <CxField label={translate('componentProps.user.form.password', 'Password')} htmlFor="reset-password" required>
        <input
          type="password" name="password" id="reset-password" value={formData.password} onChange={onInputChange} required
          className="cx-dlg-input" autoComplete="new-password"
          placeholder={translate('componentProps.user.form.password.placeholder', 'Enter new password')}
        />
      </CxField>
    </CxDialog>
  );
};

export default ResetPasswordModal;
