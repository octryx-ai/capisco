import React from 'react';
import { useTranslation } from 'react-i18next';
import { TypeIcon } from '../../Objects/TypeIcon';
import { DecisionButtons, SuggestionBadge } from './SuggestionBadge';
import { LibraryIconPicker } from './LibraryIconPicker';
import { TypePropertiesTable } from './TypePropertiesTable';
import { TypeActionsEditor } from './TypeActionsEditor';
import { TypeFieldsEditor } from './TypeFieldsEditor';
import { provenanceLine } from './ontologyDraft';
import type { OntologyEditor } from './useOntologyEditor';
import type { ObjectProperty, ObjectType, Specialization, SuggestionStatus } from './ontologyTypes';

interface ObjectTypeEditorProps {
  editor: OntologyEditor;
  type: ObjectType;
  onChange: (next: ObjectType) => void;
  onDecide: (decision: SuggestionStatus) => void;
  onReview: (column: string) => void;
}

/** Everything about one object type: names, icon, title, super type, properties, record fields and actions. */
export const ObjectTypeEditor: React.FC<ObjectTypeEditorProps> = ({ editor, type, onChange, onDecide, onReview }) => {
  const { t } = useTranslation();
  const { model } = editor;
  const set = (patch: Partial<ObjectType>) => onChange({ ...type, ...patch });
  const setProperty = (column: string, patch: Partial<ObjectProperty>) =>
    set({ properties: type.properties.map(p => (p.column === column ? { ...p, ...patch } : p)) });
  const links = model.specializations.filter(s => s.subType === type.key && s.status !== 'REJECTED');
  const parent = links.find(s => s.status === 'ACCEPTED')?.superType || links[0]?.superType || '';
  const others = model.objectTypes.filter(o => o.key !== type.key && o.status !== 'REJECTED');

  /** A hand-made is-a link replaces the previous hand-made one; detected links are decided, not removed. */
  const extend = (superType: string) => {
    const kept = model.specializations.filter(s => !(s.subType === type.key && s.provenance?.signals.includes('manual')));
    const next: Specialization[] = superType ? [...kept, { subType: type.key, superType, status: 'ACCEPTED' }] : kept;
    editor.edit({ ...model, specializations: next });
  };

  return (
    <div className="ont-detail">
      <div className="ont-detail__head">
        <TypeIcon icon={type.icon} size={20} />
        <h3>{type.name}</h3>
        <SuggestionBadge status={type.status} provenance={type.provenance} />
        <DecisionButtons status={type.status} disabled={editor.busy} onDecide={onDecide} />
      </div>
      <p className="ont-hint">
        {type.abstractType ? t('ontology.type.abstract', { defaultValue: 'Abstract · rows of its subtypes' }) : (
          <>
            <code className="cx-code">{type.table || '-'}</code> · {type.dataSourceName || '-'} · {t('ontology.type.key', { defaultValue: 'key' })} <code className="cx-code">{type.keyColumn}</code>
            {type.datasetKey ? <> · {t('ontology.type.datasetShort', { defaultValue: 'dataset' })} <code className="cx-code">{type.datasetKey}</code></> : null}
          </>
        )}
        {type.provenance ? ` · ${provenanceLine(type.provenance)}` : ''}
      </p>
      <div className="ont-grid">
        <label className="ont-field">
          <span>{t('ontology.type.name', { defaultValue: 'Name' })}</span>
          <input value={type.name} onChange={e => set({ name: e.target.value })} />
        </label>
        <label className="ont-field">
          <span>{t('ontology.type.plural', { defaultValue: 'Plural' })}</span>
          <input value={type.plural} onChange={e => set({ plural: e.target.value })} />
        </label>
        <div className="ont-field">
          <span>{t('ontology.type.icon', { defaultValue: 'Icon' })}</span>
          <LibraryIconPicker value={type.icon} label={t('ontology.type.icon', { defaultValue: 'Icon' })} onChange={icon => set({ icon })} />
        </div>
        <label className="ont-field">
          <span>{t('ontology.type.title', { defaultValue: 'Title column' })}</span>
          <select value={type.titleColumn} onChange={e => set({ titleColumn: e.target.value })}>
            {[type.keyColumn, ...type.properties.map(p => p.column)].filter((c, i, all) => all.indexOf(c) === i).map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="ont-field">
          <span>{t('ontology.type.extends', { defaultValue: 'Is a' })}</span>
          <select value={parent} onChange={e => extend(e.target.value)}>
            <option value="">–</option>
            {others.map(o => (
              <option key={o.key} value={o.key}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <label className="ont-field">
          <span>{t('ontology.type.page', { defaultValue: 'Object page' })}</span>
          <input value={type.page || ''} placeholder="/appbuilder/12/view?id={id}" onChange={e => set({ page: e.target.value })} />
        </label>
      </div>
      {links.filter(s => s.status === 'SUGGESTED').map(s => (
        <div key={s.key || s.superType} className="ont-isa">
          <span>{t('ontology.type.suggestedIsA', { defaultValue: 'Suggested: is a {{type}}', type: others.find(o => o.key === s.superType)?.name || s.superType })}</span>
          <SuggestionBadge status={s.status} provenance={s.provenance} />
          <DecisionButtons status={s.status} disabled={editor.busy} onDecide={d => s.key && editor.decide('specialization', s.key, d)} />
        </div>
      ))}
      <h4 className="ont-subtitle">{t('ontology.type.properties', { defaultValue: 'Properties' })}</h4>
      <TypePropertiesTable properties={type.properties} taxonomies={model.taxonomies} onChange={setProperty}
        onReview={type.datasetKey ? onReview : undefined} />
      <h4 className="ont-subtitle">{t('ontology.type.fields', { defaultValue: 'Record fields' })}</h4>
      <TypeFieldsEditor api={editor.api} workspace={editor.workspace} type={type} types={model.objectTypes}
        taxonomies={model.taxonomies} onChange={(fields, fieldsWorkflow) => set({ fields, fieldsWorkflow })} />
      <h4 className="ont-subtitle">{t('ontology.type.actions', { defaultValue: 'Actions' })}</h4>
      <TypeActionsEditor api={editor.api} workspace={editor.workspace} actions={type.actions || []} onChange={actions => set({ actions })} />
    </div>
  );
};
