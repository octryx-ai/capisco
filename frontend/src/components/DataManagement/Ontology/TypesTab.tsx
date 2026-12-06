import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Boxes, Plus } from 'lucide-react';
import { EmptyState, Segmented } from '../../ui';
import { TypeIcon } from '../../Objects/TypeIcon';
import { ObjectGraphCanvas } from '../../Objects/graph/ObjectGraphCanvas';
import { BulkDecisionBar } from './BulkDecisionBar';
import { ObjectTypeEditor } from './ObjectTypeEditor';
import { SuggestionBadge } from './SuggestionBadge';
import { schemaGraph } from './schemaGraph';
import { withType } from './ontologyDraft';
import type { OntologyEditor } from './useOntologyEditor';
import type { ReviewTarget } from './TaxonomiesTab';

interface TypesTabProps {
  editor: OntologyEditor;
  onReview: (target: ReviewTarget) => void;
}

/** The schema graph of types, relations and is-a links (or a list), with the selected type in the side panel. */
export const TypesTab: React.FC<TypesTabProps> = ({ editor, onReview }) => {
  const { t } = useTranslation();
  const { model } = editor;
  const [view, setView] = useState<'graph' | 'list'>('graph');
  const [selected, setSelected] = useState<string | null>(null);
  const current = model.objectTypes.find(type => type.key === selected) || null;
  const graph = useMemo(() => schemaGraph(model, (isAbstract, table) =>
    isAbstract ? t('ontology.type.abstractShort', { defaultValue: 'abstract' }) : table || ''), [model, t]);
  const addAbstract = () => {
    const name = t('ontology.type.newAbstract', { defaultValue: 'New super type' });
    editor.edit({ ...model, objectTypes: [...model.objectTypes, { key: '', name, plural: name, icon: 'box', keyColumn: 'id',
      titleColumn: 'id', properties: [], status: 'ACCEPTED', abstractType: true }] });
  };

  if (!model.objectTypes.length) {
    return <EmptyState icon={Boxes} title={t('ontology.type.none', { defaultValue: 'No object types yet' })}
      description={t('ontology.type.noneHint', { defaultValue: 'Detect on a data source above.' })} />;
  }
  return (
    <div className="ont-types">
      <div className="ont-types__main">
        <div className="ont-toolbar ont-toolbar--tight">
          <Segmented ariaLabel={t('ontology.view', { defaultValue: 'View' })} value={view} onChange={setView}
            options={[{ value: 'graph', label: t('ontology.view.graph', { defaultValue: 'Graph' }) }, { value: 'list', label: t('ontology.view.list', { defaultValue: 'List' }) }]} />
          <BulkDecisionBar kind="type" noun={t('ontology.bulk.types', { defaultValue: 'types' })} items={model.objectTypes} busy={editor.busy} onDecideAll={editor.decideAll} />
          <BulkDecisionBar kind="specialization" noun={t('ontology.bulk.isa', { defaultValue: 'is-a links' })} items={model.specializations} busy={editor.busy} onDecideAll={editor.decideAll} />
          <button type="button" className="btn-ghost ont-small ont-push" onClick={addAbstract}>
            <Plus className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            {t('ontology.type.addAbstract', { defaultValue: 'Super type' })}
          </button>
        </div>
        {view === 'graph' ? (
          <ObjectGraphCanvas nodes={graph.nodes} edges={graph.edges} selected={current?.key} onSelect={setSelected}
            label={t('ontology.graph.label', { defaultValue: 'Object types, relations and is-a links' })} />
        ) : (
          <ul className="ont-list ont-list--plain" aria-label={t('ontology.tab.types', { defaultValue: 'Object types' })}>
            {model.objectTypes.map(type => (
              <li key={type.key || type.name}>
                <button type="button" className={`ont-list__item${current?.key === type.key ? ' is-selected' : ''}`}
                  aria-current={current?.key === type.key} onClick={() => setSelected(type.key)}>
                  <TypeIcon icon={type.icon} size={16} />
                  <span className="ont-list__name">{type.name}</span>
                  <span className="ont-hint">{type.abstractType ? t('ontology.type.abstractShort', { defaultValue: 'abstract' }) : type.table}</span>
                  <SuggestionBadge status={type.status} provenance={type.provenance} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <aside className="ont-side" aria-label={t('ontology.type.panel', { defaultValue: 'Selected type' })}>
        {current ? (
          <ObjectTypeEditor editor={editor} type={current} onChange={next => editor.edit(withType(model, next))}
            onDecide={decision => editor.decide('type', current.key, decision)}
            onReview={column => onReview({ type: current.key, column })} />
        ) : (
          <EmptyState icon={Boxes} title={t('ontology.type.pick', { defaultValue: 'Select a type' })} />
        )}
      </aside>
    </div>
  );
};
