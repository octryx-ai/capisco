import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { conceptRows, freeCode } from './conceptTree';
import type { Concept, Taxonomy } from './ontologyTypes';

interface ConceptTreeEditorProps {
  taxonomy: Taxonomy;
  onChange: (next: Taxonomy) => void;
}

/** The concepts of a taxonomy as an indented tree: label, synonyms and broader concept per row; add and remove. */
export const ConceptTreeEditor: React.FC<ConceptTreeEditorProps> = ({ taxonomy, onChange }) => {
  const { t } = useTranslation();
  const [label, setLabel] = useState('');
  const setConcept = (code: string, patch: Partial<Concept>) =>
    onChange({ ...taxonomy, concepts: taxonomy.concepts.map(c => (c.code === code ? { ...c, ...patch } : c)) });
  const remove = (code: string) =>
    onChange({ ...taxonomy, concepts: taxonomy.concepts.filter(c => c.code !== code).map(c => (c.parent === code ? { ...c, parent: null } : c)) });
  const add = () => {
    if (!label.trim()) return;
    onChange({ ...taxonomy, concepts: [...taxonomy.concepts, { code: freeCode(taxonomy, label), label: label.trim(), altLabels: [], parent: null }] });
    setLabel('');
  };

  return (
    <div className="ont-concepts">
      <table className="ont-table">
        <thead>
          <tr>
            <th>{t('ontology.concept.label', { defaultValue: 'Concept' })}</th>
            <th>{t('ontology.concept.code', { defaultValue: 'Code' })}</th>
            <th>{t('ontology.concept.synonyms', { defaultValue: 'Synonyms' })}</th>
            <th>{t('ontology.concept.parent', { defaultValue: 'Broader' })}</th>
            <th aria-label={t('ontology.concept.remove', { defaultValue: 'Remove concept' })} />
          </tr>
        </thead>
        <tbody>
          {conceptRows(taxonomy.concepts).map(({ concept, depth }) => (
            <tr key={concept.code}>
              <td style={{ paddingLeft: `${0.5 + depth * 1.1}rem` }}>
                <input aria-label={t('ontology.concept.label', { defaultValue: 'Concept' })} value={concept.label}
                  onChange={e => setConcept(concept.code, { label: e.target.value })} />
              </td>
              <td>
                <code>{concept.code}</code>
              </td>
              <td>
                <input aria-label={t('ontology.concept.synonymsOf', { defaultValue: 'Synonyms of {{label}}', label: concept.label })}
                  value={concept.altLabels.join(', ')} placeholder="–"
                  onChange={e => setConcept(concept.code, { altLabels: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })} />
              </td>
              <td>
                <select aria-label={t('ontology.concept.parent', { defaultValue: 'Broader' })} value={concept.parent || ''}
                  onChange={e => setConcept(concept.code, { parent: e.target.value || null })}>
                  <option value="">–</option>
                  {taxonomy.concepts.filter(c => c.code !== concept.code).map(c => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <button type="button" className="btn-ghost ont-small" aria-label={t('ontology.concept.remove', { defaultValue: 'Remove concept' })}
                  onClick={() => remove(concept.code)}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ont-row ont-row--tight">
        <input aria-label={t('ontology.concept.new', { defaultValue: 'New concept' })} value={label} placeholder={t('ontology.concept.new', { defaultValue: 'New concept' })}
          onChange={e => setLabel(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} />
        <button type="button" className="btn-secondary ont-small" disabled={!label.trim()} onClick={add}>
          <Plus className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
          {t('ontology.concept.add', { defaultValue: 'Add concept' })}
        </button>
      </div>
    </div>
  );
};
