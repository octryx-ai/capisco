import React from 'react';
import { ListChecks } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ComponentPropertiesProps } from '../registry';
import { PropField } from '../../components/props/PropField';
import { PropSection } from '../../components/props/PropSection';
import { PropTitleSlot } from '../../components/props/frameContext';

/** Which object the widget shows: workspace (empty = the current one), object type and id. */
export const ObjectFieldsProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const set = (key: string, value: string) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  return (
    <PropSection id="objectfields.object" defaultOpen icon={<ListChecks />}
      title={t('props.objectfields.section', { defaultValue: 'Object' })} summary={`${p.objectType || '-'} · ${p.objectId || '-'}`}>
      <PropTitleSlot />
      <PropField label={t('props.objectfields.objectType', { defaultValue: 'Object type' })}>
        <input value={p.objectType || ''} placeholder="ticket" onChange={e => set('objectType', e.target.value)} />
      </PropField>
      <PropField label={t('props.objectfields.objectId', { defaultValue: 'Object id' })}>
        <input value={p.objectId || ''} placeholder="${param.id}" onChange={e => set('objectId', e.target.value)} />
      </PropField>
      <PropField label={t('props.objectfields.workspace', { defaultValue: 'Workspace (empty = current)' })}>
        <input value={p.workspace || ''} onChange={e => set('workspace', e.target.value)} />
      </PropField>
    </PropSection>
  );
};
