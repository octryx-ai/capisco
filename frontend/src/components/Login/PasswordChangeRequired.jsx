import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../ui/Layout';
import { CxCard } from '../ui/CxTable';
import { CxField, CxFieldGrid } from '../ui/CxDialog';
import { Notice } from '../ui/SettingsSection';

/** Kept in step with OwnPasswordService.MIN_LENGTH on the server. */
export const MIN_PASSWORD_LENGTH = 12;

/**
 * The only screen a session sees while its password has to be changed: the
 * bootstrap administrator at the first sign-in, or a user whose password an
 * administrator set or reset. No navigation; after the change the app opens.
 */
const PasswordChangeRequired = () => {
  const { t } = useTranslation();
  const { user, changePassword, logout } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const serverError = (code) => {
    switch (code) {
      case 'CURRENT_PASSWORD_WRONG':
        return t('auth.passwordChange.error.currentWrong', 'The current password is not correct.');
      case 'PASSWORD_TOO_SHORT':
        return t('auth.passwordChange.error.tooShort', 'The new password needs at least {{min}} characters.',
          { min: MIN_PASSWORD_LENGTH });
      case 'PASSWORD_TOO_LONG':
        return t('auth.passwordChange.error.tooLong', 'The new password is too long (at most 72 bytes).');
      case 'PASSWORD_UNCHANGED':
        return t('auth.passwordChange.error.unchanged', 'The new password has to differ from the current one.');
      case 'PASSWORD_NOT_ALLOWED':
        return t('auth.passwordChange.error.notAllowed', 'The initial administrator password cannot be used.');
      default:
        return t('auth.passwordChange.error.failed', 'The password could not be changed. Please try again.');
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (next.length < MIN_PASSWORD_LENGTH) {
      setError(serverError('PASSWORD_TOO_SHORT'));
      return;
    }
    if (next === current) {
      setError(serverError('PASSWORD_UNCHANGED'));
      return;
    }
    if (next !== confirm) {
      setError(t('auth.passwordChange.error.mismatch', 'The two new passwords do not match.'));
      return;
    }
    setBusy(true);
    setError(null);
    const result = await changePassword(current, next);
    if (!result.ok) {
      setError(serverError(result.code));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 overflow-y-auto bg-gray-50 p-4 dark:bg-gray-900">
      <div className="mx-auto mt-6 w-full max-w-xl">
        <PageHeader
          title={t('auth.passwordChange.title', 'Set a new password')}
          meta={user?.username}
          description={t('auth.passwordChange.intro',
            'Your password was set by an administrator. Choose your own password before you continue.')}
        />
        <form onSubmit={submit} noValidate>
          <CxCard title={t('auth.passwordChange.sectionTitle', 'Password')}>
            {error && <Notice tone="danger" role="alert">{error}</Notice>}
            <CxFieldGrid cols={1}>
              <CxField label={t('auth.passwordChange.current', 'Current password')} htmlFor="pwc-current">
                <input className="cx-dlg-input" id="pwc-current" type="password" autoComplete="current-password" value={current}
                       onChange={(e) => setCurrent(e.target.value)} disabled={busy} autoFocus />
              </CxField>
              <CxField
                label={t('auth.passwordChange.new', 'New password')}
                htmlFor="pwc-new"
                help={t('auth.passwordChange.rule', 'At least {{min}} characters.', { min: MIN_PASSWORD_LENGTH })}
              >
                <input className="cx-dlg-input" id="pwc-new" type="password" autoComplete="new-password" value={next}
                       onChange={(e) => setNext(e.target.value)} disabled={busy} />
              </CxField>
              <CxField label={t('auth.passwordChange.confirm', 'Repeat new password')} htmlFor="pwc-confirm">
                <input className="cx-dlg-input" id="pwc-confirm" type="password" autoComplete="new-password" value={confirm}
                       onChange={(e) => setConfirm(e.target.value)} disabled={busy} />
              </CxField>
            </CxFieldGrid>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="cx-btn" onClick={logout} disabled={busy}>
                {t('auth.passwordChange.signOut', 'Sign out')}
              </button>
              <button type="submit" className="cx-btn cx-btn--primary" disabled={busy}>
                <KeyRound size={13} aria-hidden="true" />
                {busy
                  ? t('auth.passwordChange.saving', 'Saving...')
                  : t('auth.passwordChange.submit', 'Set password and continue')}
              </button>
            </div>
          </CxCard>
        </form>
      </div>
    </div>
  );
};

export default PasswordChangeRequired;
