import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader, Segmented } from '../../ui/Layout';
import { CxCard, CxEmpty, CxTableCard } from '../../ui/CxTable';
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

  return (
    <div className="ont-types">
      <div className="ont-types__main">
        <PageHeader title={t('ontology.tab.types', { defaultValue: 'Object types' })} count={model.objectTypes.length}
          description={t('ontology.type.noneHint', { defaultValue: 'Detect on a data source above.' })}
          filters={<Segmented ariaLabel={t('ontology.view', { defaultValue: 'View' })} value={view} onChange={setView}
            options={[{ value: 'graph', label: t('ontology.view.graph', { defaultValue: 'Graph' }) }, { value: 'list', label: t('ontology.view.list', { defaultValue: 'List' }) }]} />}>
          <BulkDecisionBar kind="type" noun={t('ontology.bulk.types', { defaultValue: 'types' })} items={model.objectTypes} busy={editor.busy} onDecideAll={editor.decideAll} />
          <BulkDecisionBar kind="specialization" noun={t('ontology.bulk.isa', { defaultValue: 'is-a links' })} items={model.specializations} busy={editor.busy} onDecideAll={editor.decideAll} />
          {model.objectTypes.length > 0 && (
            <button type="button" className="cx-btn cx-btn--primary" onClick={addAbstract}>
              <Plus size={14} aria-hidden="true" />
              {t('ontology.type.addAbstract', { defaultValue: 'Super type' })}
            </button>
          )}
        </PageHeader>
        {model.objectTypes.length === 0 ? (
          <CxEmpty>{t('ontology.type.none', { defaultValue: 'No object types yet' })}</CxEmpty>
        ) : view === 'graph' ? (
          <ObjectGraphCanvas nodes={graph.nodes} edges={graph.edges} selected={current?.key} onSelect={setSelected}
            label={t('ontology.graph.label', { defaultValue: 'Object types, relations and is-a links' })} />
        ) : (
          <CxTableCard caption={t('ontology.tab.types', { defaultValue: 'Object types' })} hasRows empty={null}
            columns={[
              { label: t('ontology.type.name', { defaultValue: 'Name' }) },
              { label: t('ontology.relation.decision', { defaultValue: 'Decision' }), width: '9rem' }
            ]}>
            {model.objectTypes.map(type => (
              <tr key={type.key || type.name}>
                <td>
                  <button type="button" className="cx-btn max-w-full [&[aria-current=true]]:bg-[var(--apb-hover)]"
                    aria-current={current?.key === type.key} onClick={() => setSelected(type.key)}>
                    <TypeIcon icon={type.icon} size={16} />
                    <span className="cx-table__name">{type.name}</span>
                  </button>
                  <span className="cx-table__desc block">{type.abstractType ? t('ontology.type.abstractShort', { defaultValue: 'abstract' }) : type.table}</span>
                </td>
                <td><SuggestionBadge status={type.status} provenance={type.provenance} /></td>
              </tr>
            ))}
          </CxTableCard>
        )}
      </div>
      <aside className="ont-side !border-0 !bg-transparent !p-0" aria-label={t('ontology.type.panel', { defaultValue: 'Selected type' })}>
        {current ? (
          <CxCard>
            <ObjectTypeEditor editor={editor} type={current} onChange={next => editor.edit(withType(model, next))}
              onDecide={decision => editor.decide('type', current.key, decision)}
              onReview={column => onReview({ type: current.key, column })} />
          </CxCard>
        ) : (
          <CxEmpty>{t('ontology.type.pick', { defaultValue: 'Select a type' })}</CxEmpty>
        )}
      </aside>
    </div>
  );
};
