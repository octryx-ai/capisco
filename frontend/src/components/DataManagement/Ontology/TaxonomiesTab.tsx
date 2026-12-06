import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderTree, Plus } from 'lucide-react';
import { Code, EmptyState } from '../../ui';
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

  return (
    <div className="ont-split">
      <div className="ont-list">
        <div className="ont-list__tools">
          <button type="button" className="btn-secondary ont-small" onClick={create}>
            <Plus className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            {t('ontology.taxonomy.add', { defaultValue: 'New taxonomy' })}
          </button>
          <BulkDecisionBar kind="taxonomy" noun={t('ontology.bulk.taxonomies', { defaultValue: 'taxonomies' })} items={model.taxonomies} busy={editor.busy} onDecideAll={editor.decideAll} />
        </div>
        {model.taxonomies.map((x, i) => (
          <button key={x.key || `new-${i}`} type="button" className={`ont-list__item${i === selected ? ' is-selected' : ''}`}
            onClick={() => { setSelected(i); onReview(null); }}>
            <FolderTree className="h-4 w-4" aria-hidden="true" />
            <span className="ont-list__name">{x.name}</span>
            <span className="ont-count">{x.concepts.length}</span>
            <SuggestionBadge status={x.status} />
          </button>
        ))}
      </div>
      {!taxonomy ? (
        <EmptyState icon={FolderTree} title={t('ontology.taxonomy.empty', { defaultValue: 'No taxonomies yet' })} />
      ) : (
        <div className="ont-detail">
          <div className="ont-detail__head">
            <FolderTree className="h-5 w-5" aria-hidden="true" />
            <input className="ont-title-input" aria-label={t('ontology.taxonomy.name', { defaultValue: 'Name' })} value={taxonomy.name}
              onChange={e => change({ ...taxonomy, name: e.target.value })} />
            <SuggestionBadge status={taxonomy.status} provenance={taxonomy.provenance} />
            {taxonomy.key && (
              <DecisionButtons status={taxonomy.status} disabled={editor.busy}
                onDecide={d => editor.decide('taxonomy', taxonomy.key as string, d)} />
            )}
          </div>
          {taxonomy.source && (
            <p className="ont-hint">
              <Code>{taxonomy.source.table}</Code> · {taxonomy.source.kind.toLowerCase()} · <Code>{taxonomy.source.codeColumn}</Code>
              {taxonomy.source.parentColumn ? <> → <Code>{taxonomy.source.parentColumn}</Code></> : null}
            </p>
          )}
          <div className="ont-bound">
            {boundProperties(model, taxonomy.key || '').map(({ type, property }) => (
              <button key={`${type.key}.${property.column}`} type="button"
                className={`ont-chip${review?.type === type.key && review.column === property.column ? ' is-selected' : ''}`}
                onClick={() => onReview({ type: type.key, column: property.column })}>
                <TypeIcon icon={type.icon} size={14} /> {type.name} · {property.label}
              </button>
            ))}
          </div>
          {review && reviewed === taxonomy.key && (
            <ClassificationPanel editor={editor} type={review.type} column={review.column} taxonomy={taxonomy} onTaxonomy={change} />
          )}
          <ConceptTreeEditor taxonomy={taxonomy} onChange={change} />
        </div>
      )}
    </div>
  );
};
