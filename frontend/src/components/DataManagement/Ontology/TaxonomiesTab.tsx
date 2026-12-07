import React, { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderTree, Plus } from 'lucide-react';
import { PageHeader } from '../../ui/Layout';
import { CxCard, CxTableCard } from '../../ui/CxTable';
import { CxField } from '../../ui/CxDialog';
import { TypeIcon } from '../../Objects/TypeIcon';
import { BulkDecisionBar } from './BulkDecisionBar';
import { ClassificationPanel } from './ClassificationPanel';
import { ConceptTreeEditor } from './ConceptTreeEditor';
import { DecisionButtons, SuggestionBadge } from './SuggestionBadge';
import { boundProperties, withTaxonomy } from './conceptTree';
import type { OntologyEditor } from './useOntologyEditor';
import type { Taxonomy } from './ontologyTypes';

export interface ReviewTarget {
  type: string;
  column: string;
}

interface TaxonomiesTabProps {
  editor: OntologyEditor;
  review: ReviewTarget | null;
  onReview: (target: ReviewTarget | null) => void;
}

/** Taxonomies of the draft: list, concept tree, the properties each classifies and their unmapped values. */
export const TaxonomiesTab: React.FC<TaxonomiesTabProps> = ({ editor, review, onReview }) => {
  const { t } = useTranslation();
  const { model } = editor;
  const [selected, setSelected] = useState(0);
  const nameId = useId();
  const reviewed = review ? model.objectTypes.find(x => x.key === review.type)?.properties.find(p => p.column === review.column)?.taxonomy : null;
  useEffect(() => {
    const index = reviewed ? model.taxonomies.findIndex(x => x.key === reviewed) : -1;
    if (index >= 0) setSelected(index);
  }, [reviewed, model.taxonomies]);
  const taxonomy = model.taxonomies[selected] || null;
  const change = (next: Taxonomy) => editor.edit(withTaxonomy(model, selected, next));
  const create = () => {
    editor.edit({ ...model, taxonomies: [...model.taxonomies, { name: t('ontology.taxonomy.newName', { defaultValue: 'New taxonomy' }), concepts: [], status: 'ACCEPTED' }] });
    setSelected(model.taxonomies.length);
  };

  const title = t('ontology.tab.taxonomies', { defaultValue: 'Taxonomies' });
  const nameLabel = t('ontology.taxonomy.name', { defaultValue: 'Name' });
  return (
    <div className="ont-stack">
      <PageHeader title={title} count={model.taxonomies.length}>
        <BulkDecisionBar kind="taxonomy" noun={t('ontology.bulk.taxonomies', { defaultValue: 'taxonomies' })} items={model.taxonomies} busy={editor.busy} onDecideAll={editor.decideAll} />
        <button type="button" className="cx-btn cx-btn--primary" onClick={create}>
          <Plus size={14} aria-hidden="true" />
          {t('ontology.taxonomy.add', { defaultValue: 'New taxonomy' })}
        </button>
      </PageHeader>
      <div className="ont-split">
        <CxTableCard caption={title} hasRows={model.taxonomies.length > 0}
          empty={t('ontology.taxonomy.empty', { defaultValue: 'No taxonomies yet' })}
          columns={[
            { label: nameLabel },
            { label: t('ontology.taxonomy.concepts', { defaultValue: 'Concepts' }), align: 'right', width: '5rem' },
            { label: t('ontology.relation.decision', { defaultValue: 'Decision' }), width: '6rem' }
          ]}>
          {model.taxonomies.map((x, i) => (
            <tr key={x.key || `new-${i}`}>
              <td>
                <button type="button" className="cx-btn max-w-full [&[aria-current=true]]:bg-[var(--apb-hover)]" aria-current={i === selected}
                  onClick={() => { setSelected(i); onReview(null); }}>
                  <FolderTree size={14} aria-hidden="true" />
                  <span className="cx-table__name">{x.name}</span>
                </button>
              </td>
              <td className="text-right tabular-nums">{x.concepts.length}</td>
              <td><SuggestionBadge status={x.status} /></td>
            </tr>
          ))}
        </CxTableCard>
        {taxonomy && (
          <CxCard className="[&>.cx-card__body]:grid [&>.cx-card__body]:gap-3">
            <div className="ont-detail__head">
              <CxField label={nameLabel} htmlFor={nameId}>
                <input id={nameId} className="cx-dlg-input" value={taxonomy.name}
                  onChange={e => change({ ...taxonomy, name: e.target.value })} />
              </CxField>
              <SuggestionBadge status={taxonomy.status} provenance={taxonomy.provenance} />
              {taxonomy.key && (
                <DecisionButtons status={taxonomy.status} disabled={editor.busy}
                  onDecide={d => editor.decide('taxonomy', taxonomy.key as string, d)} />
              )}
            </div>
            {taxonomy.source && (
              <div className="ont-hint">
                <code>{taxonomy.source.table}</code> · {taxonomy.source.kind.toLowerCase()} · <code>{taxonomy.source.codeColumn}</code>
                {taxonomy.source.parentColumn ? <> → <code>{taxonomy.source.parentColumn}</code></> : null}
              </div>
            )}
            <div className="ont-bound">
              {boundProperties(model, taxonomy.key || '').map(({ type, property }) => (
                <button key={`${type.key}.${property.column}`} type="button"
                  className="cx-btn aria-pressed:bg-[var(--apb-hover)]" aria-pressed={review?.type === type.key && review.column === property.column}
                  onClick={() => onReview({ type: type.key, column: property.column })}>
                  <TypeIcon icon={type.icon} size={14} /> {type.name} · {property.label}
                </button>
              ))}
            </div>
            {review && reviewed === taxonomy.key && (
              <ClassificationPanel editor={editor} type={review.type} column={review.column} taxonomy={taxonomy} onTaxonomy={change} />
            )}
            <ConceptTreeEditor taxonomy={taxonomy} onChange={change} />
          </CxCard>
        )}
      </div>
    </div>
  );
};
