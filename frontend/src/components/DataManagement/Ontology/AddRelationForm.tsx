import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { acceptedTypes } from './ontologyDraft';
import type { Cardinality, OntologyModel, RelationType } from './ontologyTypes';

interface AddRelationFormProps {
  model: OntologyModel;
  onAdd: (relation: RelationType) => void;
}

const blank = (): RelationType => ({
  sourceType: '', targetType: '', sourceColumn: '', targetColumn: '', cardinality: 'MANY_TO_ONE',
  forwardName: '', backwardName: '', status: 'ACCEPTED'
});

/** A relation by hand between two accepted types, abstract ones included; the server marks it manual and accepted. */
export const AddRelationForm: React.FC<AddRelationFormProps> = ({ model, onAdd }) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<RelationType>(blank());
  const types = acceptedTypes(model);
  const columnsOf = (key: string) => {
    const type = types.find(candidate => candidate.key === key);
    return type ? Array.from(new Set([type.keyColumn, ...type.properties.map(p => p.column)].filter(Boolean))) : [];
  };
  const set = (patch: Partial<RelationType>) => setDraft(current => ({ ...current, ...patch }));
  const complete = draft.sourceType && draft.targetType && draft.sourceColumn && draft.targetColumn && draft.forwardName && draft.backwardName;

  if (types.length === 0) {
    return <p className="ont-hint">{t('ontology.relation.addNeedsTypes', { defaultValue: 'Accept object types first to relate them by hand.' })}</p>;
  }
  const typeSelect = (value: string, onPick: (key: string) => void, label: string) => (
    <label className="ont-field">
      <span>{label}</span>
      <select value={value} onChange={e => onPick(e.target.value)}>
        <option value="">-</option>
        {types.map(type => (
          <option key={type.key} value={type.key}>
            {type.name}
          </option>
        ))}
      </select>
    </label>
  );
  const columnSelect = (type: string, value: string, onPick: (column: string) => void, label: string) => (
    <label className="ont-field">
      <span>{label}</span>
      <select value={value} onChange={e => onPick(e.target.value)} disabled={!type}>
        <option value="">-</option>
        {columnsOf(type).map(column => (
          <option key={column} value={column}>
            {column}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <form className="ont-card" onSubmit={e => { e.preventDefault(); if (complete) { onAdd(draft); setDraft(blank()); } }}>
      <h3 className="ont-card__title">{t('ontology.relation.add', { defaultValue: 'Add relation by hand' })}</h3>
      <div className="ont-grid">
        {typeSelect(draft.sourceType, key => set({ sourceType: key, sourceColumn: '' }), t('ontology.relation.source', { defaultValue: 'From type' }))}
        {columnSelect(draft.sourceType, draft.sourceColumn, column => set({ sourceColumn: column }), t('ontology.relation.sourceColumn', { defaultValue: 'From column' }))}
        {typeSelect(draft.targetType, key => set({ targetType: key, targetColumn: '' }), t('ontology.relation.target', { defaultValue: 'To type' }))}
        {columnSelect(draft.targetType, draft.targetColumn, column => set({ targetColumn: column }), t('ontology.relation.targetColumn', { defaultValue: 'To column' }))}
        <label className="ont-field">
          <span>{t('ontology.relation.cardinality', { defaultValue: 'Cardinality' })}</span>
          <select value={draft.cardinality} onChange={e => set({ cardinality: e.target.value as Cardinality })}>
            <option value="MANY_TO_ONE">n:1</option>
            <option value="ONE_TO_ONE">1:1</option>
          </select>
        </label>
        <label className="ont-field">
          <span>{t('ontology.relation.forward', { defaultValue: 'Name forward' })}</span>
          <input value={draft.forwardName} onChange={e => set({ forwardName: e.target.value })} />
        </label>
        <label className="ont-field">
          <span>{t('ontology.relation.backward', { defaultValue: 'Name backward' })}</span>
          <input value={draft.backwardName} onChange={e => set({ backwardName: e.target.value })} />
        </label>
      </div>
      <button type="submit" className="btn-primary" disabled={!complete}>
        <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
        {t('ontology.relation.addButton', { defaultValue: 'Add relation' })}
      </button>
    </form>
  );
};
