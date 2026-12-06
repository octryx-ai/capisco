import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { WORKSPACES_CHANGED } from '../../hooks/useWorkspaces';
import WorkspaceIconCard from '../Workspaces/WorkspaceIconCard';
import { fetchContent, GeneralFields, saveGeneral, settingsError, WorkspaceContentData, WorkspaceSettings } from './workspaceSettingsApi';

interface Props {
  settings: WorkspaceSettings;
  onSaved: () => void;
}

/** A page's address as a start page. */
const pagePath = (pageId: number) => `/appbuilder/${pageId}/view`;

/** Name, description, icon, colour and start page; owners and administrators change them, builders read them. */
const GeneralTab: React.FC<Props> = ({ settings, onSaved }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const canEdit = settings.rights.manage;
  const [draft, setDraft] = useState<GeneralFields>({
    name: settings.name, description: settings.description || '', icon: settings.icon, color: settings.color,
    startPath: settings.startPath || ''
  });
  const [content, setContent] = useState<WorkspaceContentData | null>(null);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchContent(getBackendUrl(), getApiHeaders(), settings.key).then(setContent).catch(() => setContent(null));
    // Once per workspace: auth callbacks may be new on every render.
  }, [settings.key]);

  const update = (patch: Partial<GeneralFields>) => setDraft(current => ({ ...current, ...patch }));
  const pages = (content?.applications || []).flatMap(app => app.pages.map(page => ({ app, page })));
  const knownStart = !draft.startPath || pages.some(({ page }) => pagePath(page.id) === draft.startPath);

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await saveGeneral(getBackendUrl(), getApiHeaders(), settings.key, { ...draft, startPath: draft.startPath || null });
      setMessage({ error: false, text: t('workspaceSettings.saved', { defaultValue: 'Saved.' }) });
      window.dispatchEvent(new Event(WORKSPACES_CHANGED));
      onSaved();
    } catch (e) {
      setMessage({ error: true, text: settingsError(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {!canEdit && (
        <p className="wss-readonly">
          {t('workspaceSettings.readOnly', { defaultValue: 'Only owners of this workspace and administrators change these settings.' })}
        </p>
      )}
      <div className="wsa-card">
        <div className="wsa-fields">
          <label className="wsa-field" htmlFor="wss-name">
            {t('workspaces.name', { defaultValue: 'Name' })}
            <input id="wss-name" className="wsa-input" value={draft.name} maxLength={80} disabled={!canEdit}
              onChange={e => update({ name: e.target.value })} />
          </label>
          <label className="wsa-field" htmlFor="wss-start">
            {t('workspaceSettings.startPage', { defaultValue: 'Start page' })}
            <select id="wss-start" className="wsa-input" value={draft.startPath || ''} disabled={!canEdit}
              onChange={e => update({ startPath: e.target.value })}>
              <option value="">{t('workspaceSettings.startPageDefault', { defaultValue: 'The start page with its applications' })}</option>
              {!knownStart && <option value={draft.startPath || ''}>{draft.startPath}</option>}
              {pages.map(({ app, page }) => (
                <option key={page.id} value={pagePath(page.id)}>{`${app.name} › ${page.name}`}</option>
              ))}
            </select>
          </label>
          <label className="wsa-field is-wide" htmlFor="wss-desc">
            {t('workspaces.description', { defaultValue: 'Description' })}
            <input id="wss-desc" className="wsa-input" value={draft.description || ''} maxLength={500} disabled={!canEdit}
              onChange={e => update({ description: e.target.value })} />
          </label>
        </div>
      </div>
      <WorkspaceIconCard icon={draft.icon} color={draft.color} name={draft.name}
        appCount={content?.applications.length ?? 0} onChange={patch => update(patch)} disabled={!canEdit} />
      {message && <p className={message.error ? 'wsa-errors' : 'wsa-status'} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
      {canEdit && (
        <div className="wsa-actions">
          <span className="wsa-spacer" />
          <button type="button" className="wsa-btn is-primary" disabled={busy || !draft.name.trim()} onClick={save}>
            {t('props.common.save', { defaultValue: 'Save' })}
          </button>
        </div>
      )}
    </>
  );
};

export default GeneralTab;
