import React from 'react';
import { useTranslation } from 'react-i18next';
import { ListOrdered } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { PropField, PropSection, PropTitleSlot, SegmentedControl } from '../../components/props';

export const TocProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const update = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  return (
    <PropSection id="toc.settings" defaultOpen icon={<ListOrdered />} title={t('widget.tableOfContents.label', { defaultValue: 'Table of contents' })}>
      <PropField label={t('widget.tableOfContents.title', { defaultValue: 'Title (empty = "Contents", "t:key" for i18n)' })}>
        <input type="text" value={props.title || ''} onChange={e => update('title', e.target.value)} />
      </PropField>
      <SegmentedControl label={t('widget.tableOfContents.depth', { defaultValue: 'Heading levels' })} value={String(Number(props.depth) || 2)}
        onChange={value => update('depth', Number(value))}
        options={[{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]} />
      <PropTitleSlot />
    </PropSection>
  );
};
