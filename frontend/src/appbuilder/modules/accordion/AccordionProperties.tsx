import React from 'react';
import { Rows, Settings2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { JsonListEditor, PropField, PropSection, PropTitleSlot, ToggleField } from '../../components/props';
import { parseJsonList } from '../../components/props/list/jsonList';

/** Accordion: its sections (id, title, HTML content) and how they open. */
export const AccordionProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const updateProperty = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const sections = parseJsonList(props.sections || '');
  const allowMultiple = String(props.allowMultiple ?? 'true') === 'true';
  const contentIsHtml = String(props.contentIsHtml ?? 'true') === 'true';

  return (
    <>
      <PropSection
        id="accordion.sections"
        defaultOpen
        icon={<Rows />}
        title={t('props.panel.sectionsList', { defaultValue: 'Sections' })}
        summary={
          sections.invalid
            ? t('props.common.jsonUnreadable', { defaultValue: 'JSON cannot be read' })
            : sections.rows
                .map(row => row.title || row.id)
                .filter(Boolean)
                .join(', ') || t('props.panel.listCount', { defaultValue: '{{count}} entries', count: 0 })
        }
      >
        <JsonListEditor
          label={t('props.panel.sectionsList', { defaultValue: 'Sections' })}
          value={props.sections || ''}
          onChange={json => updateProperty('sections', json)}
          newRow={() => ({ id: '', title: '', content: '' })}
          rowsOpen={false}
          columns={[
            { key: 'id', label: 'ID' },
            { key: 'title', label: t('props.panel.colTitle', { defaultValue: 'Title' }) },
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
        id="accordion.behaviour"
        icon={<Settings2 />}
        title={t('props.panel.behaviour', { defaultValue: 'Behaviour' })}
        summary={[
          allowMultiple
            ? t('props.accordion.summaryMultiple', { defaultValue: 'several open' })
            : t('props.accordion.summarySingle', { defaultValue: 'one open' }),
          props.defaultOpen
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <ToggleField
          label={t('props.accordion.allowMultiple', { defaultValue: 'Several sections open at once' })}
          checked={allowMultiple}
          onChange={checked => updateProperty('allowMultiple', checked ? 'true' : 'false')}
        />
        <PropField label={t('props.accordion.defaultOpen', { defaultValue: 'Open on load (ids, comma separated)' })}>
          <input type="text" value={props.defaultOpen || ''} placeholder="sec1,sec2" onChange={event => updateProperty('defaultOpen', event.target.value)} />
        </PropField>
        <PropTitleSlot />
      </PropSection>
    </>
  );
};
