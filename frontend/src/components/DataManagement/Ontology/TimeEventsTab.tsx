import React from 'react';
import { useTranslation } from 'react-i18next';
import { History } from 'lucide-react';
import { EmptyState } from '../../ui';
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
  if (!model.timeEvents.length) {
    return <EmptyState icon={History} title={t('ontology.event.none', { defaultValue: 'No time events yet' })} />;
  }
  const rename = (key: string, name: string) =>
    editor.edit({ ...model, timeEvents: model.timeEvents.map(e => (e.key === key ? { ...e, name } : e)) });
  const reassign = (key: string, objectType: string) =>
    editor.edit({ ...model, timeEvents: model.timeEvents.map(e => (e.key === key ? { ...e, objectType } : e)) });

  return (
    <div className="ont-stack">
    <div className="ont-toolbar ont-toolbar--tight">
      <BulkDecisionBar kind="timeEvent" noun={t('ontology.bulk.events', { defaultValue: 'time events' })} items={model.timeEvents} busy={editor.busy} onDecideAll={editor.decideAll} />
    </div>
    <table className="ont-table">
      <thead>
        <tr>
          <th>{t('ontology.event.name', { defaultValue: 'Name' })}</th>
          <th>{t('ontology.event.table', { defaultValue: 'Table' })}</th>
          <th>{t('ontology.event.object', { defaultValue: 'Object' })}</th>
          <th>{t('ontology.event.time', { defaultValue: 'Time column' })}</th>
          <th>{t('ontology.relation.decision', { defaultValue: 'Decision' })}</th>
        </tr>
      </thead>
      <tbody>
        {model.timeEvents.map(e => (
          <tr key={e.key}>
            <td>
              <input aria-label={t('ontology.event.name', { defaultValue: 'Name' })} value={e.name} onChange={ev => rename(e.key, ev.target.value)} />
            </td>
            <td>
              <code>{e.table}</code>
            </td>
            <td>
              {typeFamily(model, e.objectType).length > 1 ? (
                <select aria-label={t('ontology.event.owner', { defaultValue: 'Object type of {{event}}', event: e.name })}
                  value={e.objectType} onChange={ev => reassign(e.key, ev.target.value)}>
                  {typeFamily(model, e.objectType).map(key => <option key={key} value={key}>{typeName(model, key)}</option>)}
                </select>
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
        ))}
      </tbody>
    </table>
    </div>
  );
};
