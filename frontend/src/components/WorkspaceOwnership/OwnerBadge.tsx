import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { BuildableWorkspace, moveToGlobal, moveToWorkspace, ownershipError } from './ownershipApi';
import { isGlobal, Owned } from './ownershipGroups';
import './workspaceOwnership.css';

interface Props {
  item: Owned & { id: number | string };
  /** Kind as the server names it: workflow, dataset, mapping-list. */
  kind: string;
  workspaces: BuildableWorkspace[];
  admin: boolean;
  onChanged?: () => void;
}

/** Who owns an object; administrators move it to Global or into a workspace from here. */
const OwnerBadge: React.FC<Props> = ({ item, kind, workspaces, admin, onChanged }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const [error, setError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const global = isGlobal(item);
  const owner = workspaces.find(ws => ws.id === item.workspaceId);
  const assigned = item.assignedWorkspaceIds?.length || 0;

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
      onChanged?.();
    } catch (e) {
      setError(ownershipError(e));
    }
  };

  return (
    <span className="own-badge-wrap">
      <span className={`own-badge${global ? ' is-global' : ''}`} data-testid="owner-badge">
        {global
          ? t('ownership.badge.global', { defaultValue: 'Global · {{count}} workspaces', count: assigned })
          : owner?.name || t('ownership.badge.workspace', { defaultValue: 'Workspace' })}
      </span>
      {admin && (
        <span className="own-actions">
          {!global && (
            <button type="button" onClick={() => run(() => moveToGlobal(getBackendUrl(), getApiHeaders(), kind, item.id))}>
              {t('ownership.move.toGlobal', { defaultValue: 'Move to Global' })}
            </button>
          )}
          {choosing ? (
            <select
              aria-label={t('ownership.move.toWorkspace', { defaultValue: 'Move to workspace' })}
              defaultValue=""
              onChange={event => {
                setChoosing(false);
                const target = Number(event.target.value);
                if (target) run(() => moveToWorkspace(getBackendUrl(), getApiHeaders(), kind, item.id, target));
              }}
            >
              <option value="">{t('ownership.move.choose', { defaultValue: 'Choose…' })}</option>
              {workspaces.filter(ws => ws.id !== item.workspaceId).map(ws => (
                <option key={ws.id} value={ws.id}>{ws.name}</option>
              ))}
            </select>
          ) : (
            <button type="button" onClick={() => setChoosing(true)}>
              {t('ownership.move.toWorkspace', { defaultValue: 'Move to workspace' })}
            </button>
          )}
        </span>
      )}
      {error && <span className="own-error" role="alert"> {error}</span>}
    </span>
  );
};

export default OwnerBadge;
