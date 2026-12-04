import React from 'react';
import { Save, X } from 'lucide-react';
import { DialogShell } from '../../ui';

export const EMPTY_TARGET = {
  name: '', description: '', kind: 'FOLDER', location: '', branch: 'master',
  username: '', secret: '', authorName: '', authorEmail: '', active: true
};

/** Creates or edits a staging target: a local folder or a remote Git repository. */
const StagingTargetDialog = ({ t, edited, setEdited, onSave }) => {
  const close = () => setEdited(null);
  const field = (entryKey, label, hintText, kindName = 'text') => (
    <label className="cx-field">
      <span className="cx-field__label">{label}</span>
      <input type={kindName} value={edited[entryKey] ?? ''}
             onChange={(e) => setEdited({ ...edited, [entryKey]: e.target.value })}
             className="cx-input w-full" />
      {hintText && <span className="cx-field__help">{hintText}</span>}
    </label>
  );

  return (
    <DialogShell onClose={close} width="32rem" labelledBy="stagingpage-dialog-title">
      <div style={{ padding: '16px 20px' }}>
        <div className="flex justify-between items-center" style={{ marginBottom: '12px' }}>
          <h2 id="stagingpage-dialog-title" className="cx-section__title">
            {edited.id ? t('staging.editTarget', { defaultValue: 'Edit target' })
                           : t('staging.newTarget', { defaultValue: 'New target' })}
          </h2>
          <button type="button" className="cx-btn cx-btn--icon" onClick={close}
                  aria-label={t('common.close', { defaultValue: 'Close' })}><X size={14} /></button>
        </div>

        <div className="space-y-3">
          {field('name', t('staging.name', { defaultValue: 'Name' }))}
          {field('description', t('common.description', { defaultValue: 'Description' }))}

          <label className="cx-field">
            <span className="cx-field__label">{t('staging.kind', { defaultValue: 'Kind' })}</span>
            <select value={edited.kind}
                    onChange={(e) => setEdited({ ...edited, kind: e.target.value })}
                    className="cx-select w-full">
              <option value="FOLDER">{t('staging.folder', { defaultValue: 'Folder on this machine' })}</option>
              <option value="REMOTE">{t('staging.remote', { defaultValue: 'Remote repository (HTTPS)' })}</option>
            </select>
          </label>

          {field('location',
            edited.kind === 'FOLDER'
              ? t('staging.path', { defaultValue: 'Path' })
              : t('staging.url', { defaultValue: 'Repository URL' }))}
          {field('branch', t('staging.branch', { defaultValue: 'Branch' }),
            t('staging.branchHint', {
              defaultValue: 'The branch separates the environments - test on one, production on another.' }))}

          {edited.kind === 'REMOTE' && (
            <>
              {field('username', t('staging.username', { defaultValue: 'User name' }))}
              {field('secret', t('staging.token', { defaultValue: 'Access token' }),
                t('staging.tokenHint', {
                  defaultValue: 'Stored encrypted, never shown again. Leave empty to keep the current one.' }),
                'password')}
            </>
          )}

          {field('authorName', t('staging.authorName', { defaultValue: 'Commit author' }))}
          {field('authorEmail', t('staging.authorEmail', { defaultValue: 'Commit e-mail' }))}

          <label className="flex items-center gap-2 cx-switch-label">
            <input type="checkbox" checked={!!edited.active}
                   onChange={(e) => setEdited({ ...edited, active: e.target.checked })} />
            {t('staging.active', { defaultValue: 'Active' })}
          </label>
        </div>

        <div className="flex justify-end gap-2" style={{ marginTop: '16px' }}>
          <button type="button" onClick={close} className="cx-btn">
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button type="button" onClick={onSave} className="cx-btn cx-btn--primary">
            <Save size={13} />{t('common.save', { defaultValue: 'Save' })}
          </button>
        </div>
      </div>
    </DialogShell>
  );
};

export default StagingTargetDialog;
