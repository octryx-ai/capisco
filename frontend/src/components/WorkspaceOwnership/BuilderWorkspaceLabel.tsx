import React from 'react';
import { useTranslation } from 'react-i18next';
import { ALL_WORKSPACES, PickedWorkspace } from './ownershipGroups';
import { BuildableWorkspace } from './ownershipApi';
import './workspaceOwnership.css';

interface Props {
  picked: PickedWorkspace;
  workspace: BuildableWorkspace | null;
}

/** Names the workspace the editor works in; it follows the workspace switcher instead of offering its own choice. */
const BuilderWorkspaceLabel: React.FC<Props> = ({ picked, workspace }) => {
  const { t } = useTranslation();
  const name = picked === ALL_WORKSPACES
    ? t('ownership.picker.all', { defaultValue: 'All workspaces' })
    : workspace?.name;
  if (!name) return null;
  return (
    <span className="own-context" data-testid="builder-workspace-context">
      {t('ownership.picker.label', { defaultValue: 'Workspace' })}
      <b>{name}</b>
    </span>
  );
};

export default BuilderWorkspaceLabel;
