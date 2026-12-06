import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { DialogShell } from '../ui';
import { BuildableWorkspace, copyApplication, ownershipError } from './ownershipApi';
import './workspaceOwnership.css';

interface Props {
  application: { id: number; name: string; workspaceId?: number | null };
  workspaces: BuildableWorkspace[];
  onClose: () => void;
  onCopied: () => void;
}

/** Copy application to workspace: pages, menus and the workspace's own objects it uses; Global ones get assigned. */
const CopyApplicationDialog: React.FC<Props> = ({ application, workspaces, onClose, onCopied }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const targets = workspaces.filter(ws => ws.id !== application.workspaceId && !ws.builtIn);
  const [target, setTarget] = useState<number | ''>(targets[0]?.id ?? '');
  const [name, setName] = useState(application.name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const copy = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await copyApplication(getBackendUrl(), getApiHeaders(), application.id, target, name);
      onCopied();
      onClose();
    } catch (e) {
      setError(ownershipError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogShell onClose={onClose} width="30rem" labelledBy="copy-application-title">
      <div className="own-panel" data-testid="copy-application-dialog">
        <h3 id="copy-application-title">{t('ownership.copy.title', { defaultValue: 'Copy application to workspace' })}</h3>
        <p className="own-hint">
          {t('ownership.copy.hint', {
            defaultValue: 'Pages, menu entries and the workflows, datasets and mapping lists of this workspace that the application uses are copied. Global objects stay shared and are assigned to the target. The copy is independent.'
          })}
        </p>
        <label className="own-field">
          {t('ownership.copy.target', { defaultValue: 'Target workspace' })}
          <select value={target} onChange={e => setTarget(Number(e.target.value))}>
            {targets.map(ws => <option key={ws.id} value={ws.id}>{ws.name}</option>)}
          </select>
        </label>
        <label className="own-field">
          {t('ownership.copy.name', { defaultValue: 'Name of the copy' })}
          <input value={name} onChange={e => setName(e.target.value)} />
        </label>
        {error && <p className="own-error" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="cx-btn" onClick={onClose}>{t('common.cancel', { defaultValue: 'Cancel' })}</button>
          <button type="button" className="cx-btn cx-btn--primary" disabled={!target || busy} onClick={copy}>
            {t('ownership.copy.submit', { defaultValue: 'Copy' })}
          </button>
        </div>
      </div>
    </DialogShell>
  );
};

export default CopyApplicationDialog;
