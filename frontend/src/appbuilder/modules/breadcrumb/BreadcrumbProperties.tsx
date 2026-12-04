import React from 'react';
import { ChevronsRight, Palette } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { usePageQueryNames } from '../../hooks/usePageData';
import { ColorField, JsonListEditor, PropField, PropRow, PropSection, PropTitleSlot } from '../../components/props';
import { parseJsonList } from '../../components/props/list/jsonList';

/** Breadcrumb: the path entries (and the query their placeholders read), look. */
export const BreadcrumbProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const queryNames = usePageQueryNames();
  const props = component.properties || {};
  const updateProperty = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const items = parseJsonList(props.items || '');

  return (
    <>
      <PropSection
        id="breadcrumb.path"
        defaultOpen
        icon={<ChevronsRight />}
        title={t('props.panel.pathList', { defaultValue: 'Path' })}
        summary={
          items.invalid
            ? t('props.common.jsonUnreadable', { defaultValue: 'JSON cannot be read' })
            : items.rows
                .map(row => row.label)
                .filter(Boolean)
                .join(` ${props.separator || '/'} `) || t('props.panel.listCount', { defaultValue: '{{count}} entries', count: 0 })
        }
      >
        <JsonListEditor
          label={t('props.panel.pathList', { defaultValue: 'Path' })}
          value={props.items || ''}
          onChange={json => updateProperty('items', json)}
          newRow={() => ({ label: '' })}
          hint={t('props.breadcrumb.paramsHint', { defaultValue: 'Parameter values may contain placeholders, e.g. "params": {"orderId": "${param.orderId}"}' })}
          columns={[
            { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }) },
            { key: 'pageId', label: t('props.panel.colPageId', { defaultValue: 'Page ID' }), type: 'number', omitEmpty: true }
          ]}
        />
        <PropField label={t('props.breadcrumb.pageQuery', { defaultValue: 'Page query for placeholders (optional)' })}>
          <select value={props.queryName || ''} onChange={event => updateProperty('queryName', event.target.value)}>
            <option value="">{t('props.common.optionNone', { defaultValue: '-- none --' })}</option>
            {queryNames.map(name => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            {props.queryName && !queryNames.includes(props.queryName) && <option value={props.queryName}>{props.queryName}</option>}
          </select>
        </PropField>
        <PropTitleSlot />
      </PropSection>
      <PropSection
        id="breadcrumb.appearance"
        icon={<Palette />}
        title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
        summary={[props.separator ? `"${props.separator}"` : '', props.linkColor, props.fontSize ? `${props.fontSize} px` : ''].filter(Boolean).join(' · ')}
      >
        <PropRow>
          <PropField label={t('props.common.separator', { defaultValue: 'Separator' })}>
            <input type="text" value={props.separator ?? ''} placeholder="/" onChange={event => updateProperty('separator', event.target.value)} />
          </PropField>
          <PropField label={t('props.common.fontSize', { defaultValue: 'Font size' })} unit="px">
            <input type="number" value={props.fontSize ?? ''} placeholder="13" onChange={event => updateProperty('fontSize', event.target.value)} />
          </PropField>
        </PropRow>
        <PropRow>
          <ColorField
            label={t('props.breadcrumb.linkColor', { defaultValue: 'Link colour' })}
            value={props.linkColor || ''}
            fallback="#2f5ba8"
            onChange={next => updateProperty('linkColor', next)}
          />
          <ColorField
            label={t('props.breadcrumb.lastColor', { defaultValue: 'Colour of the last entry' })}
            value={props.activeColor || ''}
            fallback="#16181d"
            onChange={next => updateProperty('activeColor', next)}
          />
        </PropRow>
      </PropSection>
    </>
  );
};
