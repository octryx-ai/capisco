import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { WORKSPACES_CHANGED } from '../../hooks/useWorkspaces';
import MemberList from './MemberList';
import { saveMembers, searchPeople, settingsError, WorkspaceSettings } from './workspaceSettingsApi';

interface Props {
  settings: WorkspaceSettings;
  onSaved: () => void;
}

/** Owners and builders of the workspace; owners and administrators change them, the server checks it again. */
const MembersTab: React.FC<Props> = ({ settings, onSaved }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const canEdit = settings.rights.manage;
  const [owners, setOwners] = useState(settings.owners);
  const [builders, setBuilders] = useState(settings.builders);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const search = (query: string) => searchPeople(getBackendUrl(), getApiHeaders(), settings.key, query);
  const changed = owners.join() !== settings.owners.join() || builders.join() !== settings.builders.join();

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const saved = await saveMembers(getBackendUrl(), getApiHeaders(), settings.key, owners, builders);
      setOwners(saved.owners);
      setBuilders(saved.builders);
      setMessage({ error: false, text: t('workspaceSettings.members.saved', { defaultValue: 'Members saved. They see the change on their next page load.' }) });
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
        {t('workspaceSettings.members.lead', {
          defaultValue: 'Members keep their application roles: which applications someone may open stays as it is. Membership decides who builds here and who manages the workspace.'
        })}
        {!canEdit && ` ${t('workspaceSettings.members.readOnly', { defaultValue: 'Only owners and administrators change the members.' })}`}
      </p>
      <MemberList
        id="owners"
        title={t('workspaceSettings.members.owners', { defaultValue: 'Owners' })}
        hint={t('workspaceSettings.members.ownersHint', {
          defaultValue: 'Manage the members, settings, export and import of this workspace, and build in it.'
        })}
        names={owners}
        editable={canEdit}
        onChange={setOwners}
        search={search}
      />
      <MemberList
        id="builders"
        title={t('workspaceSettings.members.builders', { defaultValue: 'Builders' })}
        hint={t('workspaceSettings.members.buildersHint', {
          defaultValue: 'Build the applications, pages, workflows, datasets and mapping lists of this workspace.'
        })}
        names={builders}
        editable={canEdit}
        onChange={setBuilders}
        search={search}
      />
      {message && <p className={message.error ? 'wsa-errors' : 'wsa-status'} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
      {canEdit && (
        <div className="wsa-actions">
          <span className="wsa-spacer" />
          <button type="button" className="wsa-btn is-primary" disabled={busy || !changed} onClick={save}>
            {t('props.common.save', { defaultValue: 'Save' })}
          </button>
        </div>
      )}
    </>
  );
};

export default MembersTab;
