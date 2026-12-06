import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { moveToGlobal, moveToWorkspace, ownershipError, setAssignments } from './ownershipApi';
import useBuilderWorkspace from './useBuilderWorkspace';
import './workspaceOwnership.css';

interface WorkflowOwner {
  workspaceId?: number | null;
  global?: boolean;
  assignedWorkspaceIds?: number[];
  assignTo?: number[];
}

interface Props {
  workflowId?: string | number;
  workflow: WorkflowOwner;
  /** For a new workflow: keeps the choice in the editor's data until the first save. */
  onDraftChange: (field: string, value: unknown) => void;
  onSaved?: () => void;
}

/** "Available in": this workspace only, or Global and assigned to chosen workspaces (administrators decide Global). */
const AvailableInField: React.FC<Props> = ({ workflowId, workflow, onDraftChange, onSaved }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const { workspaces, admin, workspaceId: picked } = useBuilderWorkspace();
  const stored = workflowId ? (workflow.workspaceId === null || workflow.workspaceId === undefined) : Boolean(workflow.global);
  const [global, setGlobal] = useState(stored);
  const [owner, setOwner] = useState<number | null>(workflow.workspaceId ?? picked);
  const [assigned, setAssigned] = useState<number[]>(workflow.assignedWorkspaceIds || workflow.assignTo || []);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  useEffect(() => {
    setGlobal(stored);
    setOwner(workflow.workspaceId ?? picked);
    setAssigned(workflow.assignedWorkspaceIds || workflow.assignTo || []);
  }, [workflowId, workflow.workspaceId, workflow.assignedWorkspaceIds, picked, stored]);

  useEffect(() => {
    if (workflowId) return;
    onDraftChange('global', global);
    onDraftChange('workspaceId', global ? null : owner);
    onDraftChange('assignTo', global ? assigned : []);
  }, [workflowId, global, owner, assigned]);

  const toggle = (id: number) => setAssigned(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));

  const apply = async () => {
    setMessage(null);
    try {
      const base = getBackendUrl();
      const headers = getApiHeaders();
      if (global && workflow.workspaceId) await moveToGlobal(base, headers, 'workflow', workflowId!);
      if (!global && owner && owner !== workflow.workspaceId) await moveToWorkspace(base, headers, 'workflow', workflowId!, owner);
      if (global) await setAssignments(base, headers, 'workflow', workflowId!, assigned);
      setMessage({ error: false, text: t('ownership.availableIn.applied', { defaultValue: 'Availability saved.' }) });
      onSaved?.();
    } catch (e) {
      setMessage({ error: true, text: ownershipError(e) });
    }
  };

  const ownerName = workspaces.find(ws => ws.id === owner)?.name || t('ownership.badge.workspace', { defaultValue: 'Workspace' });
  const editable = admin || !workflowId;
  return (
    <fieldset className="own-field" data-testid="available-in">
      <legend>{t('ownership.availableIn.label', { defaultValue: 'Available in' })}</legend>
      <label>
        <input type="radio" checked={!global} disabled={!editable} onChange={() => setGlobal(false)} />
        {t('ownership.availableIn.workspaceOnly', { defaultValue: 'This workspace only' })}
        {admin && workflowId ? (
          <select value={owner ?? ''} disabled={global} onChange={e => setOwner(Number(e.target.value))}>
            {workspaces.map(ws => <option key={ws.id} value={ws.id}>{ws.name}</option>)}
          </select>
        ) : <span className="own-hint">({ownerName})</span>}
      </label>
      <label>
        <input type="radio" checked={global} disabled={!admin} onChange={() => setGlobal(true)} />
        {t('ownership.availableIn.global', { defaultValue: 'Global, assigned to …' })}
      </label>
      {global && (
        <div className="own-assign">
          {workspaces.map(ws => (
            <label key={ws.id}>
              <input type="checkbox" checked={assigned.includes(ws.id)} disabled={!admin} onChange={() => toggle(ws.id)} />
              {ws.name}
            </label>
          ))}
        </div>
      )}
      {!admin && <span className="own-hint">{t('ownership.availableIn.adminOnly', { defaultValue: 'Only an administrator makes a workflow Global.' })}</span>}
      {admin && workflowId && (
        <div><button type="button" className="wf-btn" onClick={apply}>{t('ownership.availableIn.apply', { defaultValue: 'Apply availability' })}</button></div>
      )}
      {message && <span className={message.error ? 'own-error' : 'own-hint'} role="status">{message.text}</span>}
    </fieldset>
  );
};

export default AvailableInField;
