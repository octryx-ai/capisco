import React from 'react';
import { Link } from 'react-router-dom';
import { Settings } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { WorkspaceTile } from './WorkspaceSwitcher';
import { workspaceText } from '../../hooks/useWorkspaces';
import { canOpenWorkspaceSettings, workspaceSettingsPath } from '../WorkspaceSettings/workspaceRights';

/** The workspace card at the top of the rail; its gear opens this workspace's settings for owners, builders and admins. */
const SidebarWorkspaceHead = ({ workspace, sidebarOpen, translate }) => {
  const { hasRole } = useAuth();
  const name = workspaceText(translate, workspace, 'name');
  const settingsLabel = translate('workspaceSettings.open', 'Workspace settings');
  const showGear = canOpenWorkspaceSettings(workspace, Boolean(hasRole?.('ADMIN')));
  return (
    <div className="cs-rail-head">
      <div className="cs-app" title={!sidebarOpen ? name : undefined}>
        <WorkspaceTile workspace={workspace} />
        <div className="cs-app-text">
          <strong>{name}</strong>
          <small>{translate('shell.workspace', 'Workspace')}</small>
        </div>
        {showGear && (
          <Link
            to={workspaceSettingsPath(workspace.key)}
            className="cs-app-gear"
            title={settingsLabel}
            aria-label={`${settingsLabel}: ${name}`}
            data-testid="workspace-settings-gear"
          >
            <Settings size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  );
};

export default SidebarWorkspaceHead;
