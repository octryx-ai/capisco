import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import ImportWorkspacePanel, { PreviewItem } from '../WorkspaceOwnership/ImportWorkspacePanel';
import { exportWorkspace, previewImport, runImport, settingsError, WorkspaceSettings } from './workspaceSettingsApi';

interface Props {
  settings: WorkspaceSettings;
}

interface Preview {
  items: PreviewItem[];
  summary?: Record<string, number>;
  leftOut?: string[];
}

/** Export of this workspace and import into it only, with the conflict preview for Global objects. */
const ExportImportTab: React.FC<Props> = ({ settings }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [decisions, setDecisions] = useState<Record<string, string>>({});
  const [overwriteAsked, setOverwriteAsked] = useState('');
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!settings.rights.manage) {
    return (
      <p className="wss-readonly">
        {t('workspaceSettings.transfer.ownersOnly', { defaultValue: 'Only owners of this workspace and administrators export and import it.' })}
      </p>
    );
  }

  const download = async () => {
    setMessage(null);
    try {
      const { blob, name } = await exportWorkspace(getBackendUrl(), getApiHeaders(), settings.key);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setMessage({ error: true, text: settingsError(e) });
    }
  };

  const check = async (chosen: File, chosenDecisions: Record<string, string>) => {
    setBusy(true);
    setMessage(null);
    setOverwriteAsked('');
    const r = await previewImport(getBackendUrl(), getApiHeaders(false), settings.key, chosen, chosenDecisions);
    setBusy(false);
    if (r.ok) setPreview(r.body as Preview);
    else { setPreview(null); setMessage({ error: true, text: settingsError(r.body) }); }
  };

  const importNow = async (force: boolean) => {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    const r = await runImport(getBackendUrl(), getApiHeaders(false), settings.key, file, decisions, force);
    setBusy(false);
    if (r.status === 409 && r.body?.conflictCount) { setOverwriteAsked(settingsError(r.body)); return; }
    if (!r.ok) { setMessage({ error: true, text: settingsError(r.body) }); return; }
    setOverwriteAsked('');
    setPreview(null);
    setFile(null);
    setMessage({ error: false, text: t('workspaceSettings.transfer.done', {
      defaultValue: 'Imported: {{created}} created, {{updated}} updated, {{skipped}} skipped.',
      created: r.body.created ?? 0, updated: r.body.updated ?? 0, skipped: r.body.skipped ?? 0
    }) });
  };

  return (
    <>
      <div className="wsa-card wss-section">
        <div className="wss-section-head"><h2>{t('workspaceSettings.transfer.export', { defaultValue: 'Export' })}</h2></div>
        <p className="wss-readonly">
          {t('workspaceSettings.transfer.exportHint', {
            defaultValue: 'A ZIP with everything this workspace owns and the Global objects it uses. Secrets never travel.'
          })}
        </p>
        <div><button type="button" className="wsa-btn" onClick={download}><Download size={14} aria-hidden="true" /> {t('workspaceSettings.transfer.download', { defaultValue: 'Download export' })}</button></div>
      </div>
      <div className="wsa-card wss-section">
        <div className="wss-section-head"><h2>{t('workspaceSettings.transfer.import', { defaultValue: 'Import' })}</h2></div>
        <p className="wss-readonly">
          {t('workspaceSettings.transfer.importHint', {
            defaultValue: 'Only this workspace changes. Same-named objects of other workspaces stay untouched; nothing is deleted.'
          })}
        </p>
        <label className="wsa-btn" style={{ justifySelf: 'start' }}>
          <Upload size={14} aria-hidden="true" /> {t('workspaceSettings.transfer.choose', { defaultValue: 'Choose a ZIP…' })}
          <input type="file" accept=".zip" hidden onChange={e => {
            const chosen = e.target.files?.[0];
            e.target.value = '';
            if (!chosen) return;
            setFile(chosen);
            setDecisions({});
            check(chosen, {});
          }} />
        </label>
        {preview && file && (
          <>
            <p className="wss-summary">
              <span>{file.name}</span>
              {Object.entries(preview.summary || {}).map(([verdict, count]) => <span key={verdict}>{verdict}: <b>{count}</b></span>)}
            </p>
            {(preview.leftOut || []).map(note => <p key={note} className="wss-readonly">{note}</p>)}
            <ImportWorkspacePanel items={preview.items || []} workspaceKey={settings.key} decisions={decisions}
              admin={settings.rights.admin}
              onDecision={(path, decision) => { const next = { ...decisions, [path]: decision }; setDecisions(next); check(file, next); }} />
            {overwriteAsked ? (
              <p className="wsa-errors" role="alert">
                {overwriteAsked}{' '}
                <button type="button" className="wsa-btn is-danger" disabled={busy} onClick={() => importNow(true)}>
                  {t('workspaceSettings.transfer.force', { defaultValue: 'Import anyway' })}
                </button>
              </p>
            ) : (
              <div><button type="button" className="wsa-btn is-primary" disabled={busy} onClick={() => importNow(false)}>
                {t('workspaceSettings.transfer.run', { defaultValue: 'Import into this workspace' })}
              </button></div>
            )}
          </>
        )}
      </div>
      {message && <p className={message.error ? 'wsa-errors' : 'wsa-status'} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    </>
  );
};

export default ExportImportTab;
