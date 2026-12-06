import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import type { OntologyApi } from './ontologyApi';
import type { ObjectAction, WorkflowChoice } from './ontologyTypes';

interface TypeActionsEditorProps {
  api: OntologyApi;
  workspace: string;
  actions: ObjectAction[];
  onChange: (next: ObjectAction[]) => void;
}

/** The buttons of the type's object page; each runs a workflow of the workspace with the object. */
export const TypeActionsEditor: React.FC<TypeActionsEditorProps> = ({ api, workspace, actions, onChange }) => {
  const { t } = useTranslation();
  const [workflows, setWorkflows] = useState<WorkflowChoice[]>([]);
  useEffect(() => {
    api.workflows(workspace).then(setWorkflows).catch(() => setWorkflows([]));
  }, [api, workspace]);
  const set = (index: number, patch: Partial<ObjectAction>) => onChange(actions.map((a, i) => (i === index ? { ...a, ...patch } : a)));
  const first = workflows[0]?.name;

  return (
    <div className="ont-actions">
      {actions.map((action, index) => (
        <div key={action.key || index} className="ont-actions__row">
          <input aria-label={t('ontology.action.label', { defaultValue: 'Button label' })} value={action.label}
            onChange={e => set(index, { label: e.target.value })} />
          <select aria-label={t('ontology.action.workflow', { defaultValue: 'Workflow' })} value={action.workflow}
            onChange={e => set(index, { workflow: e.target.value })}>
            {!workflows.some(w => w.name === action.workflow) && <option value={action.workflow}>{action.workflow}</option>}
            {workflows.map(w => (
              <option key={w.id} value={w.name}>
                {w.name}
              </option>
            ))}
          </select>
          <button type="button" className="btn-ghost ont-small" aria-label={t('ontology.action.remove', { defaultValue: 'Remove action' })}
            onClick={() => onChange(actions.filter((_, i) => i !== index))}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
      <button type="button" className="btn-ghost ont-small" disabled={!first}
        onClick={() => first && onChange([...actions, { label: first, workflow: first }])}>
        <Plus className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
        {first ? t('ontology.action.add', { defaultValue: 'Add action' }) : t('ontology.action.none', { defaultValue: 'No workflow in this workspace' })}
      </button>
    </div>
  );
};
