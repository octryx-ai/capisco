import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { WORKSPACES_CHANGED } from '../../hooks/useWorkspaces';
import { WORKSPACE_THEME_KEYS } from '../Layout/workspaceTheme';
import { saveTheme, settingsError, WorkspaceSettings } from './workspaceSettingsApi';

interface Props {
  settings: WorkspaceSettings;
  onSaved: () => void;
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

const LABELS: Record<string, string> = {
  accent: 'Accent',
  pageBackground: 'Page background',
  headerBackground: 'Header background',
  headerText: 'Header text',
  sidebarBackground: 'Sidebar background',
  sidebarText: 'Sidebar text',
  shellBorder: 'Shell border',
  navigationSurface: 'Active navigation item',
  navigationHover: 'Navigation hover'
};

/** The workspace's look while it is open: accent, page background, header and sidebar colours and a dark shell. */
const ThemeTab: React.FC<Props> = ({ settings, onSaved }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const canEdit = settings.rights.manage;
  const [draft, setDraft] = useState<Record<string, string>>({ ...(settings.theme || {}) });
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: string, value: string) =>
    setDraft(current => {
      const next = { ...current };
      if (value) next[key] = value;
      else delete next[key];
      return next;
    });
  const invalid = Object.entries(draft).some(([key, value]) => key !== 'mode' && !HEX.test(value));

  const save = async (theme: Record<string, string>) => {
    setBusy(true);
    setMessage(null);
    try {
      await saveTheme(getBackendUrl(), getApiHeaders(), settings.key, theme);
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
      <p className="wss-readonly">
        {t('workspaceSettings.theme.lead', {
          defaultValue: 'Colours this workspace brings to the header, the sidebar and its pages while it is open. Empty fields keep the instance design.'
        })}
      </p>
      <div className="wsa-card">
        <div className="wsa-fields">
          {WORKSPACE_THEME_KEYS.map(key => (
            <div key={key} className="wsa-field">
              <label htmlFor={`wss-theme-${key}`}>{t(`workspaceSettings.theme.${key}`, { defaultValue: LABELS[key] })}</label>
              <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="color" tabIndex={-1} aria-label={t('workspaceSettings.theme.picker', { defaultValue: 'Pick a colour' })}
                  value={HEX.test(draft[key] || '') && draft[key].length === 7 ? draft[key] : '#ffffff'}
                  disabled={!canEdit} onChange={e => set(key, e.target.value)} style={{ width: 32, height: 28, padding: 0, border: 'none' }} />
                <input id={`wss-theme-${key}`} className="wsa-input" value={draft[key] || ''} placeholder="#1f2933" maxLength={7}
                  disabled={!canEdit} aria-invalid={!!draft[key] && !HEX.test(draft[key])} onChange={e => set(key, e.target.value.trim())} />
              </span>
            </div>
          ))}
          <label className="wsa-field" htmlFor="wss-theme-mode">
            {t('workspaceSettings.theme.mode', { defaultValue: 'Shell' })}
            <select id="wss-theme-mode" className="wsa-input" value={draft.mode || ''} disabled={!canEdit} onChange={e => set('mode', e.target.value)}>
              <option value="">{t('workspaceSettings.theme.modeFollow', { defaultValue: 'Follows light and dark mode' })}</option>
              <option value="dark">{t('workspaceSettings.theme.modeDark', { defaultValue: 'Always dark' })}</option>
            </select>
          </label>
        </div>
      </div>
      {message && <p className={message.error ? 'wsa-errors' : 'wsa-status'} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
      {canEdit && (
        <div className="wsa-actions">
          <button type="button" className="wsa-btn" disabled={busy} onClick={() => { setDraft({}); void save({}); }}>
            {t('workspaceSettings.theme.reset', { defaultValue: 'Use the instance design' })}
          </button>
          <span className="wsa-spacer" />
          <button type="button" className="wsa-btn is-primary" disabled={busy || invalid} onClick={() => void save(draft)}>
            {t('props.common.save', { defaultValue: 'Save' })}
          </button>
        </div>
      )}
    </>
  );
};

export default ThemeTab;
