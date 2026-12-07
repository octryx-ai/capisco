import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader } from '../../ui/Layout';
import { CxTableCard } from '../../ui/CxTable';
import { CxDialog, CxField } from '../../ui/CxDialog';
import { AddRelationForm } from './AddRelationForm';
import { BulkDecisionBar } from './BulkDecisionBar';
import { DecisionButtons, SuggestionBadge } from './SuggestionBadge';
import { acceptedTypes, relationLabel, withRelation } from './ontologyDraft';
import type { Cardinality } from './ontologyTypes';
import type { OntologyEditor } from './useOntologyEditor';

const CARDINALITY: Record<Cardinality, string> = { ONE_TO_ONE: '1:1', MANY_TO_ONE: 'n:1', MANY_TO_MANY: 'n:m' };

/** The relations with their names, columns and decisions, and the form for one by hand. */
export const RelationsTab: React.FC<{ editor: OntologyEditor }> = ({ editor }) => {
  const { t } = useTranslation();
  const { model } = editor;
  const [adding, setAdding] = useState(false);
  const canAdd = acceptedTypes(model).length > 0;
  const title = t('ontology.tab.relations', { defaultValue: 'Relations' });
  const forwardLabel = t('ontology.relation.forward', { defaultValue: 'Name forward' });
  const backwardLabel = t('ontology.relation.backward', { defaultValue: 'Name backward' });
  return (
    <div className="ont-stack">
      <PageHeader title={title} count={model.relations.length}
        description={!canAdd ? t('ontology.relation.addNeedsTypes', { defaultValue: 'Accept object types first to relate them by hand.' }) : undefined}>
        <BulkDecisionBar kind="relation" noun={t('ontology.bulk.relations', { defaultValue: 'relations' })} items={model.relations} busy={editor.busy} onDecideAll={editor.decideAll} />
        <button type="button" className="cx-btn cx-btn--primary" disabled={!canAdd} onClick={() => setAdding(true)}>
          <Plus size={14} aria-hidden="true" />
          {t('ontology.relation.addButton', { defaultValue: 'Add relation' })}
        </button>
      </PageHeader>
      <CxTableCard caption={title} hasRows={model.relations.length > 0}
        empty={t('ontology.relation.none', { defaultValue: 'No relations yet' })}
        columns={[
          { label: t('ontology.relation.relation', { defaultValue: 'Relation' }) },
          { label: t('ontology.relation.columns', { defaultValue: 'Columns' }) },
          { label: forwardLabel },
          { label: backwardLabel },
          { label: t('ontology.relation.decision', { defaultValue: 'Decision' }), width: '12rem' }
        ]}>
        {model.relations.map(r => (
          <tr key={r.key || `${r.sourceType}-${r.sourceColumn}`}>
            <td>
              <span className="cx-table__name">{relationLabel(model, r)}</span> <span className="cx-table__desc">{CARDINALITY[r.cardinality]}</span>
            </td>
            <td>
              <code>{r.sourceColumn}</code> → <code>{r.targetColumn}</code>
              {r.linkTable && <div className="ont-hint">{t('ontology.relation.via', { defaultValue: 'via {{table}}', table: r.linkTable })}</div>}
            </td>
            <td>
              <CxField>
                <input className="cx-dlg-input" aria-label={forwardLabel} value={r.forwardName}
                  onChange={e => r.key && editor.edit(withRelation(model, r.key, { forwardName: e.target.value }))} />
              </CxField>
            </td>
            <td>
              <CxField>
                <input className="cx-dlg-input" aria-label={backwardLabel} value={r.backwardName}
                  onChange={e => r.key && editor.edit(withRelation(model, r.key, { backwardName: e.target.value }))} />
              </CxField>
            </td>
            <td>
              <SuggestionBadge status={r.status} provenance={r.provenance} />
              {r.key && <DecisionButtons status={r.status} disabled={editor.busy} onDecide={d => editor.decide('relation', r.key as string, d)} />}
            </td>
          </tr>
        ))}
      </CxTableCard>
      {adding && (
        <CxDialog title={t('ontology.relation.add', { defaultValue: 'Add relation by hand' })} onClose={() => setAdding(false)}>
          <AddRelationForm model={model} onAdd={relation => {
            editor.edit({ ...model, relations: [...model.relations, relation] });
            setAdding(false);
          }} />
        </CxDialog>
      )}
    </div>
  );
};
