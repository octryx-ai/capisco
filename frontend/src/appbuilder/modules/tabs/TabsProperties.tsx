import React from 'react';
import { PanelTop, Settings2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { JsonListEditor, PropField, PropSection, PropTitleSlot, SegmentedControl, ToggleField } from '../../components/props';
import { parseJsonList } from '../../components/props/list/jsonList';

/** Tabs: the tabs (id, label, HTML content), look, start tab and change event. */
export const TabsProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const updateProperty = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const tabs = parseJsonList(props.tabs || '');
  const contentIsHtml = String(props.contentIsHtml ?? 'true') === 'true';
  const variant = props.variant === 'pill' ? 'pill' : 'line';

  return (
    <>
      <PropSection
        id="tabs.tabs"
        defaultOpen
        icon={<PanelTop />}
        title={t('props.tabs.sectionTabs', { defaultValue: 'Tabs' })}
        summary={
          tabs.invalid
            ? t('props.common.jsonUnreadable', { defaultValue: 'JSON cannot be read' })
            : tabs.rows
                .map(row => row.label || row.id)
                .filter(Boolean)
                .join(', ') || t('props.panel.listCount', { defaultValue: '{{count}} entries', count: 0 })
        }
      >
        <JsonListEditor
          label={t('props.panel.tabsList', { defaultValue: 'Tabs ("t:key" for i18n labels)' })}
          value={props.tabs || ''}
          onChange={json => updateProperty('tabs', json)}
          newRow={() => ({ id: '', label: '', content: '' })}
          rowsOpen={false}
          columns={[
            { key: 'id', label: 'ID' },
            { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }) },
            { key: 'content', label: t('props.panel.colContent', { defaultValue: 'Content (HTML)' }), type: 'textarea' }
          ]}
        />
        <ToggleField
          label={t('props.renderHtml', { defaultValue: 'Render the content as HTML (sanitised)' })}
          checked={contentIsHtml}
          onChange={checked => updateProperty('contentIsHtml', checked ? 'true' : 'false')}
        />
      </PropSection>
      <PropSection
        id="tabs.behaviour"
        icon={<Settings2 />}
        title={t('props.panel.behaviour', { defaultValue: 'Behaviour' })}
        summary={[
          variant === 'pill' ? t('props.tabs.variantPills', { defaultValue: 'Pills' }) : t('props.tabs.variantUnderline', { defaultValue: 'Underline' }),
          props.defaultTabId,
          props.eventName
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <SegmentedControl
          label={t('props.common.display', { defaultValue: 'Display' })}
          value={variant}
          onChange={value => updateProperty('variant', value)}
          options={[
            { value: 'line', label: t('props.tabs.variantUnderline', { defaultValue: 'Underline' }) },
            { value: 'pill', label: t('props.tabs.variantPills', { defaultValue: 'Pills' }) }
          ]}
        />
        <PropField label={t('props.tabs.defaultTab', { defaultValue: 'Default tab (id, empty = first tab)' })}>
          <input type="text" value={props.defaultTabId || ''} onChange={event => updateProperty('defaultTabId', event.target.value)} />
        </PropField>
        <PropField label={t('props.tabs.changeEvent', { defaultValue: 'Event name on a tab change' })}>
          <input
            type="text"
            value={props.eventName || ''}
            placeholder="appbuilder-tab-changed"
            onChange={event => updateProperty('eventName', event.target.value)}
          />
        </PropField>
        <PropTitleSlot />
      </PropSection>
    </>
  );
};
