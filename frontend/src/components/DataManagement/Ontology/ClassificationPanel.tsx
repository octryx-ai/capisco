import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loading } from '../../ui';
import { errorsOf } from './ontologyApi';
import { freeCode, withSynonym } from './conceptTree';
import type { OntologyEditor } from './useOntologyEditor';
import type { ClassificationReview, Taxonomy } from './ontologyTypes';

interface ClassificationPanelProps {
  editor: OntologyEditor;
  type: string;
  column: string;
  taxonomy: Taxonomy;
  onTaxonomy: (next: Taxonomy) => void;
}

/** The values of one classified column: which name a concept (and how), which do not and can be added. */
export const ClassificationPanel: React.FC<ClassificationPanelProps> = ({ editor, type, column, taxonomy, onTaxonomy }) => {
  const { t } = useTranslation();
  const [review, setReview] = useState<ClassificationReview | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [target, setTarget] = useState<Record<string, string>>({});

  useEffect(() => {
    setReview(null);
    setFailed(null);
    editor.api.classification(editor.workspace, type, column).then(setReview).catch(e => setFailed(errorsOf(e, '')[0]));
  }, [editor.api, editor.workspace, type, column]);

  if (failed !== null) {
    return <p className="ont-errors" role="alert">{failed || t('ontology.classification.failed', { defaultValue: 'The values could not be read.' })}</p>;
  }
  if (!review) return <Loading inline />;
  const known = (value: string) => taxonomy.concepts.some(c => c.code === value || c.label === value || c.altLabels.includes(value));
  return (
    <div className="ont-classify">
      <h4 className="ont-subtitle">
        {t('ontology.classification.title', { defaultValue: '{{column}}: {{mapped}} mapped, {{unmapped}} unmapped', column,
          mapped: review.mapped.length, unmapped: review.unmapped.length })}
      </h4>
      {review.unmapped.length > 0 && (
        <table className="ont-table">
          <thead>
            <tr>
              <th>{t('ontology.classification.value', { defaultValue: 'Unmapped value' })}</th>
              <th className="ont-num">{t('ontology.classification.objects', { defaultValue: 'Objects' })}</th>
              <th>{t('ontology.classification.concept', { defaultValue: 'Concept' })}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {review.unmapped.map(v => (
              <tr key={v.value}>
                <td><code>{v.value}</code></td>
                <td className="ont-num">{v.count}</td>
                <td>
                  <select aria-label={t('ontology.classification.conceptFor', { defaultValue: 'Concept for {{value}}', value: v.value })}
                    value={target[v.value] || ''} onChange={e => setTarget({ ...target, [v.value]: e.target.value })}>
                    <option value="">–</option>
                    {taxonomy.concepts.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}
                  </select>
                </td>
                <td className="ont-nowrap">
                  {known(v.value) ? <span className="ont-hint">{t('ontology.classification.added', { defaultValue: 'Added, save to apply' })}</span> : (
                    <>
                      <button type="button" className="btn-secondary ont-small" disabled={!target[v.value]}
                        onClick={() => onTaxonomy(withSynonym(taxonomy, target[v.value], v.value))}>
                        {t('ontology.classification.asSynonym', { defaultValue: 'Add as synonym' })}
                      </button>
                      <button type="button" className="btn-ghost ont-small"
                        onClick={() => onTaxonomy({ ...taxonomy, concepts: [...taxonomy.concepts,
                          { code: freeCode(taxonomy, v.value), label: v.value, altLabels: [v.value], parent: target[v.value] || null }] })}>
                        {t('ontology.classification.asConcept', { defaultValue: 'Add as concept' })}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <table className="ont-table ont-table--muted">
        <thead>
          <tr>
            <th>{t('ontology.classification.mappedValue', { defaultValue: 'Mapped value' })}</th>
            <th className="ont-num">{t('ontology.classification.objects', { defaultValue: 'Objects' })}</th>
            <th>{t('ontology.classification.concept', { defaultValue: 'Concept' })}</th>
            <th>{t('ontology.classification.via', { defaultValue: 'By' })}</th>
          </tr>
        </thead>
        <tbody>
          {review.mapped.map(v => (
            <tr key={v.value}>
              <td><code>{v.value}</code></td>
              <td className="ont-num">{v.count}</td>
              <td>{v.conceptLabel}</td>
              <td>{v.via === 'code' ? t('ontology.classification.byCode', { defaultValue: 'code' })
                : v.via === 'label' ? t('ontology.classification.byLabel', { defaultValue: 'label' })
                : t('ontology.classification.bySynonym', { defaultValue: 'synonym' })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
