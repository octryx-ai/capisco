import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useWorkspaces } from '../../hooks/useWorkspaces';
import { PageHeader, Tabs } from '../ui';
import { fetchSettings, settingsError, WorkspaceSettings } from './workspaceSettingsApi';
import GeneralTab from './GeneralTab';
import ThemeTab from './ThemeTab';
import MembersTab from './MembersTab';
import ContentTab from './ContentTab';
import GlobalTab from './GlobalTab';
import ExportImportTab from './ExportImportTab';
import '../Workspaces/Workspaces.css';
import './workspaceSettings.css';

const TABS = ['general', 'theme', 'members', 'content', 'global', 'transfer'] as const;
type TabId = typeof TABS[number];

/*
 * The settings of one workspace, opened from the gear next to its name: /workspaces/<key>/settings?tab=<tab>.
 * Opening them makes the workspace the active one, so editors opened from Content work in it.
 */
const WorkspaceSettingsPage: React.FC = () => {
  const { t } = useTranslation();
  const { key = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const { active, setActive, workspaces } = useWorkspaces();
  const [settings, setSettings] = useState<WorkspaceSettings | null>(null);
  const [error, setError] = useState('');
  const requested = params.get('tab') as TabId | null;
  const tab: TabId = requested && TABS.includes(requested) ? requested : 'general';

  const reload = useCallback(async () => {
    try {
      setSettings(await fetchSettings(getBackendUrl(), getApiHeaders(), key));
      setError('');
    } catch (e) {
      setSettings(null);
      setError(settingsError(e));
    }
    // The key decides what is loaded; auth callbacks may be new on every render.
  }, [key]);

  useEffect(() => { reload(); }, [reload]);

  useEffect(() => {
    if (active && active.key !== key && workspaces.some(ws => ws.key === key)) setActive(key);
  }, [key, active, workspaces, setActive]);

  const tabs = [
    { id: 'general', label: t('workspaceSettings.tab.general', { defaultValue: 'General' }) },
    { id: 'theme', label: t('workspaceSettings.tab.theme', { defaultValue: 'Theme' }) },
    { id: 'members', label: t('workspaceSettings.tab.members', { defaultValue: 'Members' }) },
    { id: 'content', label: t('workspaceSettings.tab.content', { defaultValue: 'Content' }) },
    { id: 'global', label: t('workspaceSettings.tab.global', { defaultValue: 'Global' }) },
    { id: 'transfer', label: t('workspaceSettings.tab.transfer', { defaultValue: 'Export / Import' }) }
  ];

  return (
    <section className="wss">
      <PageHeader
        eyebrow={t('workspaceSettings.open', { defaultValue: 'Workspace settings' })}
        title={settings?.name || key}
        description={t('workspaceSettings.lead', {
          defaultValue: 'Everything this workspace is made of, in one place. Owners manage it; builders build in it.'
        })}
      />
      {error && <p className="wsa-errors" role="alert">{error}</p>}
      {settings && (
        <>
          <Tabs
            tabs={tabs}
            active={tab}
            onChange={(id: string) => setParams({ tab: id }, { replace: true })}
            label={t('workspaceSettings.open', { defaultValue: 'Workspace settings' })}
            idBase="wss"
          />
          <div role="tabpanel" id="wss-panel" aria-labelledby={`wss-tab-${tab}`} className="wss-panel">
            {tab === 'general' && <GeneralTab settings={settings} onSaved={reload} />}
            {tab === 'theme' && <ThemeTab settings={settings} onSaved={reload} />}
            {tab === 'members' && <MembersTab settings={settings} onSaved={reload} />}
            {tab === 'content' && <ContentTab settings={settings} />}
            {tab === 'global' && <GlobalTab settings={settings} />}
            {tab === 'transfer' && <ExportImportTab settings={settings} />}
          </div>
        </>
      )}
    </section>
  );
};

export default WorkspaceSettingsPage;
