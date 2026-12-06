import React from 'react';
import { useTranslation } from 'react-i18next';
import { Share2 } from 'lucide-react';
import { EmptyState } from '../../ui';
import { AddRelationForm } from './AddRelationForm';
import { BulkDecisionBar } from './BulkDecisionBar';
import { DecisionButtons, SuggestionBadge } from './SuggestionBadge';
import { relationLabel, withRelation } from './ontologyDraft';
import type { Cardinality } from './ontologyTypes';
import type { OntologyEditor } from './useOntologyEditor';

const CARDINALITY: Record<Cardinality, string> = { ONE_TO_ONE: '1:1', MANY_TO_ONE: 'n:1', MANY_TO_MANY: 'n:m' };

/** The relations with their names, columns and decisions, and the form for one by hand. */
export const RelationsTab: React.FC<{ editor: OntologyEditor }> = ({ editor }) => {
  const { t } = useTranslation();
  const { model } = editor;
  return (
    <div className="ont-stack">
      {model.relations.length === 0 && <EmptyState icon={Share2} title={t('ontology.relation.none', { defaultValue: 'No relations yet' })} />}
      <div className="ont-toolbar ont-toolbar--tight">
        <BulkDecisionBar kind="relation" noun={t('ontology.bulk.relations', { defaultValue: 'relations' })} items={model.relations} busy={editor.busy} onDecideAll={editor.decideAll} />
      </div>
      {model.relations.length > 0 && (
        <table className="ont-table">
          <thead>
            <tr>
              <th>{t('ontology.relation.relation', { defaultValue: 'Relation' })}</th>
              <th>{t('ontology.relation.columns', { defaultValue: 'Columns' })}</th>
              <th>{t('ontology.relation.forward', { defaultValue: 'Name forward' })}</th>
              <th>{t('ontology.relation.backward', { defaultValue: 'Name backward' })}</th>
              <th>{t('ontology.relation.decision', { defaultValue: 'Decision' })}</th>
            </tr>
          </thead>
          <tbody>
            {model.relations.map(r => (
              <tr key={r.key || `${r.sourceType}-${r.sourceColumn}`}>
                <td>
                  <strong>{relationLabel(model, r)}</strong> <span className="ont-score">{CARDINALITY[r.cardinality]}</span>
                </td>
                <td>
                  <code>{r.sourceColumn}</code> → <code>{r.targetColumn}</code>
                  {r.linkTable && <div className="ont-hint">{t('ontology.relation.via', { defaultValue: 'via {{table}}', table: r.linkTable })}</div>}
                </td>
                <td>
                  <input aria-label={t('ontology.relation.forward', { defaultValue: 'Name forward' })} value={r.forwardName}
                    onChange={e => r.key && editor.edit(withRelation(model, r.key, { forwardName: e.target.value }))} />
                </td>
                <td>
                  <input aria-label={t('ontology.relation.backward', { defaultValue: 'Name backward' })} value={r.backwardName}
                    onChange={e => r.key && editor.edit(withRelation(model, r.key, { backwardName: e.target.value }))} />
                </td>
                <td>
                  <SuggestionBadge status={r.status} provenance={r.provenance} />
                  {r.key && <DecisionButtons status={r.status} disabled={editor.busy} onDecide={d => editor.decide('relation', r.key as string, d)} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <AddRelationForm model={model} onAdd={relation => editor.edit({ ...model, relations: [...model.relations, relation] })} />
    </div>
  );
};
