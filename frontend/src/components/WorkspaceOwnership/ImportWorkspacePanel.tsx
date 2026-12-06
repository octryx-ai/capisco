import React from 'react';
import { useTranslation } from 'react-i18next';
import { BuildableWorkspace } from './ownershipApi';
import './workspaceOwnership.css';

export interface PreviewItem {
  kind: string;
  id: string;
  name: string;
  verdict: string;
  fields?: string[];
  noteValue?: string;
}

interface Props {
  items: PreviewItem[];
  workspaces?: BuildableWorkspace[];
  workspaceKey: string;
  /** Without it the target is fixed (the workspace settings import into their own workspace). */
  onWorkspaceChange?: (key: string) => void;
  decisions: Record<string, string>;
  onDecision: (path: string, decision: string) => void;
  admin: boolean;
}

/** Where an import goes and what happens to Global objects that differ here while other workspaces use them. */
const ImportWorkspacePanel: React.FC<Props> = ({ items, workspaces = [], workspaceKey, onWorkspaceChange, decisions, onDecision, admin }) => {
  const { t } = useTranslation();
  const target = items.find(i => i.kind === 'import-target' && i.verdict !== 'note');
  const notes = items.filter(i => i.kind === 'import-target' && i.verdict === 'note');
  const conflicts = items.filter(i => i.kind === 'global-conflicts');
  return (
    <section className="own-panel" data-testid="import-workspace-panel">
      <h3>{t('ownership.import.title', { defaultValue: 'Workspace of this import' })}</h3>
      {onWorkspaceChange && (
        <label className="own-picker">
          {t('ownership.import.target', { defaultValue: 'Import into' })}
          <select value={workspaceKey} onChange={e => onWorkspaceChange(e.target.value)}>
            <option value="">{t('ownership.import.fromBundle', { defaultValue: 'The workspace in the file' })}</option>
            {workspaces.filter(ws => !ws.builtIn).map(ws => <option key={ws.key} value={ws.key}>{ws.name}</option>)}
          </select>
        </label>
      )}
      <p className="own-hint">
        {target
          ? target.verdict === 'new'
            ? t('ownership.import.creates', { defaultValue: 'Workspace "{{key}}" does not exist yet and will be created.', key: target.name })
            : t('ownership.import.changesOnly', { defaultValue: 'Only workspace "{{key}}" changes; same-named objects of other workspaces stay untouched.', key: target.name })
          : t('ownership.import.unscoped', { defaultValue: 'The file names no single workspace: it is imported without workspace scoping.' })}
      </p>
      {notes.map(n => <p key={n.name} className="own-hint">{n.name}</p>)}
      {conflicts.length > 0 && (
        <table className="own-table" data-testid="global-conflicts">
          <thead>
            <tr>
              <th>{t('ownership.import.conflictObject', { defaultValue: 'Global object' })}</th>
              <th>{t('ownership.import.conflictAffected', { defaultValue: 'Also used by' })}</th>
              <th>{t('ownership.import.conflictDecision', { defaultValue: 'Decision' })}</th>
            </tr>
          </thead>
          <tbody>
            {conflicts.map(c => (
              <tr key={c.id}>
                <td>{c.name}<div className="own-hint">{c.id}</div></td>
                <td>{(c.fields || []).join(', ')}</td>
                <td>
                  <select value={decisions[c.id] || c.noteValue || 'KEEP'} onChange={e => onDecision(c.id, e.target.value)}>
                    <option value="KEEP">{t('ownership.import.keep', { defaultValue: 'Keep the version here' })}</option>
                    {admin && (
                      <option value="OVERWRITE">{t('ownership.import.overwrite', { defaultValue: 'Overwrite (changes the listed workspaces too)' })}</option>
                    )}
                    {!/^(datasources|service-connections|environment|modules)\//.test(c.id) && (
                      <option value="COPY">{t('ownership.import.copy', { defaultValue: 'Create a copy owned by this workspace' })}</option>
                    )}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
};

export default ImportWorkspacePanel;
