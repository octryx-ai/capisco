import React from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../ui/Layout';
import { CxTableCard } from '../../ui/CxTable';
import { CxField } from '../../ui/CxDialog';
import { BulkDecisionBar } from './BulkDecisionBar';
import { DecisionButtons, SuggestionBadge } from './SuggestionBadge';
import { typeFamily, typeName } from './ontologyDraft';
import type { OntologyEditor } from './useOntologyEditor';

/**
 * Tables of things that happen to objects, shown on the object page's timeline once accepted. An event can move to a
 * super type, abstract ones included, whose subtypes then all show it.
 */
export const TimeEventsTab: React.FC<{ editor: OntologyEditor }> = ({ editor }) => {
  const { t } = useTranslation();
  const { model } = editor;
  const rename = (key: string, name: string) =>
    editor.edit({ ...model, timeEvents: model.timeEvents.map(e => (e.key === key ? { ...e, name } : e)) });
  const reassign = (key: string, objectType: string) =>
    editor.edit({ ...model, timeEvents: model.timeEvents.map(e => (e.key === key ? { ...e, objectType } : e)) });

  const title = t('ontology.tab.events', { defaultValue: 'Time events' });
  const nameLabel = t('ontology.event.name', { defaultValue: 'Name' });
  return (
    <div className="ont-stack">
      <PageHeader title={title} count={model.timeEvents.length}>
        <BulkDecisionBar kind="timeEvent" noun={t('ontology.bulk.events', { defaultValue: 'time events' })} items={model.timeEvents} busy={editor.busy} onDecideAll={editor.decideAll} />
      </PageHeader>
      <CxTableCard caption={title} hasRows={model.timeEvents.length > 0}
        empty={t('ontology.event.none', { defaultValue: 'No time events yet' })}
        columns={[
          { label: nameLabel },
          { label: t('ontology.event.table', { defaultValue: 'Table' }) },
          { label: t('ontology.event.object', { defaultValue: 'Object' }) },
          { label: t('ontology.event.time', { defaultValue: 'Time column' }) },
          { label: t('ontology.relation.decision', { defaultValue: 'Decision' }), width: '12rem' }
        ]}>
        {model.timeEvents.map(e => {
          const owners = typeFamily(model, e.objectType);
          return (
            <tr key={e.key}>
              <td>
                <CxField>
                  <input className="cx-dlg-input font-semibold" aria-label={nameLabel} value={e.name} onChange={ev => rename(e.key, ev.target.value)} />
                </CxField>
              </td>
              <td>
                <code>{e.table}</code>
              </td>
              <td>
                {owners.length > 1 ? (
                  <CxField>
                    <select className="cx-dlg-input" aria-label={t('ontology.event.owner', { defaultValue: 'Object type of {{event}}', event: e.name })}
                      value={e.objectType} onChange={ev => reassign(e.key, ev.target.value)}>
                      {owners.map(key => <option key={key} value={key}>{typeName(model, key)}</option>)}
                    </select>
                  </CxField>
                ) : typeName(model, e.objectType)} (<code>{e.objectColumn}</code>)
              </td>
              <td>
                <code>{e.timeColumn}</code>
              </td>
              <td>
                <SuggestionBadge status={e.status} provenance={e.provenance} />
                <DecisionButtons status={e.status} disabled={editor.busy} onDecide={d => editor.decide('timeEvent', e.key, d)} />
              </td>
            </tr>
          );
        })}
      </CxTableCard>
    </div>
  );
};
