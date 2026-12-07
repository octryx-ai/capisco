import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, RotateCcw, Archive } from 'lucide-react';
import type { OntologyApi } from './ontologyApi';
import type { FieldAudience, FieldKind, ObjectField, ObjectType, Taxonomy, WorkflowChoice } from './ontologyTypes';

const KINDS: FieldKind[] = ['TEXT', 'NUMBER', 'DATE', 'FLAG', 'CHOICE', 'OBJECT', 'USER'];

interface TypeFieldsEditorProps {
  api: OntologyApi;
  workspace: string;
  type: ObjectType;
  types: ObjectType[];
  taxonomies: Taxonomy[];
  onChange: (fields: ObjectField[], workflow: string | null) => void;
}

/**
 * Record fields of a type, stored by Capisco without a table or SQL; a field is retired instead of deleted, which keeps
 * its values. The save workflow writes them from the object page.
 */
export const TypeFieldsEditor: React.FC<TypeFieldsEditorProps> = ({ api, workspace, type, types, taxonomies, onChange }) => {
  const { t } = useTranslation();
  const [workflows, setWorkflows] = useState<WorkflowChoice[]>([]);
  useEffect(() => {
    api.workflows(workspace).then(setWorkflows).catch(() => setWorkflows([]));
  }, [api, workspace]);
  const fields = type.fields || [];
  const workflow = type.fieldsWorkflow || '';
  const set = (index: number, patch: Partial<ObjectField>) =>
    onChange(fields.map((f, i) => (i === index ? { ...f, ...patch } : f)), workflow || null);
  const audience = (value: FieldAudience | undefined) => value || 'MEMBERS';
  const kindLabel = (kind: FieldKind) => t(`ontology.field.kind.${kind}`, { defaultValue: kind.charAt(0) + kind.slice(1).toLowerCase() });

  return (
    <div className="ont-fields">
      {fields.length > 0 && (
        <table className="ont-table ont-fields__table">
          <thead>
            <tr>
              <th>{t('ontology.field.label', { defaultValue: 'Label' })}</th>
              <th>{t('ontology.field.kind', { defaultValue: 'Kind' })}</th>
              <th>{t('ontology.field.values', { defaultValue: 'Values from' })}</th>
              <th>{t('ontology.field.required', { defaultValue: 'Required' })}</th>
              <th>{t('ontology.field.readers', { defaultValue: 'Seen by' })}</th>
              <th>{t('ontology.field.editors', { defaultValue: 'Changed by' })}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {fields.map((field, index) => (
              <tr key={field.key || `new-${index}`} className={field.retired ? 'ont-fields__retired' : undefined}>
                <td>
                  <input aria-label={t('ontology.field.label', { defaultValue: 'Label' })} value={field.label}
                    disabled={field.retired} onChange={e => set(index, { label: e.target.value })} />
                  {field.key && <code className="cx-code ont-fields__key">{field.key}</code>}
                </td>
                <td>
                  <select aria-label={t('ontology.field.kind', { defaultValue: 'Kind' })} value={field.kind}
                    disabled={field.retired} onChange={e => set(index, { kind: e.target.value as FieldKind, taxonomy: null, targetType: null })}>
                    {KINDS.map(k => <option key={k} value={k}>{kindLabel(k)}</option>)}
                  </select>
                </td>
                <td>
                  {field.kind === 'CHOICE' && (
                    <select aria-label={t('ontology.field.taxonomy', { defaultValue: 'Taxonomy' })} value={field.taxonomy || ''}
                      disabled={field.retired} onChange={e => set(index, { taxonomy: e.target.value || null })}>
                      <option value="">–</option>
                      {taxonomies.filter(x => x.status !== 'REJECTED').map(x => <option key={x.key} value={x.key}>{x.name}</option>)}
                    </select>
                  )}
                  {field.kind === 'OBJECT' && (
                    <select aria-label={t('ontology.field.target', { defaultValue: 'Object type' })} value={field.targetType || ''}
                      disabled={field.retired} onChange={e => set(index, { targetType: e.target.value || null })}>
                      <option value="">–</option>
                      {types.filter(x => x.status !== 'REJECTED').map(x => <option key={x.key} value={x.key}>{x.name}</option>)}
                    </select>
                  )}
                </td>
                <td>
                  <input type="checkbox" aria-label={t('ontology.field.required', { defaultValue: 'Required' })} checked={!!field.required}
                    disabled={field.retired} onChange={e => set(index, { required: e.target.checked })} />
                </td>
                {(['readers', 'editors'] as const).map(side => (
                  <td key={side}>
                    <select aria-label={t(`ontology.field.${side}`, { defaultValue: side === 'readers' ? 'Seen by' : 'Changed by' })}
                      value={audience(field[side])} disabled={field.retired}
                      onChange={e => set(index, { [side]: e.target.value as FieldAudience })}>
                      <option value="MEMBERS">{t('ontology.field.members', { defaultValue: 'Everyone who sees the object' })}</option>
                      <option value="BUILDERS">{t('ontology.field.builders', { defaultValue: 'Builders of the workspace' })}</option>
                    </select>
                  </td>
                ))}
                <td>
                  <button type="button" className="btn-ghost ont-small" onClick={() => set(index, { retired: !field.retired })}
                    aria-label={field.retired ? t('ontology.field.restore', { defaultValue: 'Use field again' }) : t('ontology.field.retire', { defaultValue: 'Retire field' })}
                    title={field.retired ? undefined : t('ontology.field.retireHint', { defaultValue: 'Hidden from now on; its values are kept.' })}>
                    {field.retired ? <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> : <Archive className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="ont-row--tight ont-fields__foot">
        <button type="button" className="btn-ghost ont-small"
          onClick={() => onChange([...fields, { label: t('ontology.field.new', { defaultValue: 'New field' }), kind: 'TEXT' }], workflow || null)}>
          <Plus className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
          {t('ontology.field.add', { defaultValue: 'Add field' })}
        </button>
        <label className="ont-fields__workflow">
          <span>{t('ontology.field.workflow', { defaultValue: 'Saved by workflow' })}</span>
          <select value={workflow} onChange={e => onChange(fields, e.target.value || null)}>
            <option value="">{t('ontology.field.noWorkflow', { defaultValue: '– read only –' })}</option>
            {workflow && !workflows.some(w => w.name === workflow) && <option value={workflow}>{workflow}</option>}
            {workflows.map(w => <option key={w.id} value={w.name}>{w.name}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
};
