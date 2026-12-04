import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link2, Palette, Type } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { BindingInput } from '../../components/common/BindingInput';
import { MappingListPicker } from '../../components/common/MappingListPicker';
import { DataSourceSection, PageLinkEditor, PropField, PropSection, PropTitleSlot, ToggleField } from '../../components/props';
import { pageLinkSummary } from '../../components/props/keyvalue/PageLinkEditor';

export const ListProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const update = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const mappingListId = props.mappingListId || '';
  const layout = props.layout === 'chips' ? 'chips' : 'rows';

  return (
    <>
      <DataSourceSection
        id="list.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        rowLimit
        selectionSource
        summary={mappingListId ? t('props.list.summaryMappingList', { defaultValue: 'Mapping list {{id}}', id: mappingListId }) : undefined}
        labels={{
          pageQueryNone: t('props.common.optionNoneUseOwnQuery', { defaultValue: '-- none (use own query) --' }),
          pageQuery: t('props.common.pageQueryPreferred', { defaultValue: 'Page query (preferred)' }),
          pageQueryHint: t('props.common.pageQueryWinsHint', { defaultValue: 'When a page query is set, the dataset and SQL below are ignored.' }),
          sql: t('props.common.sqlQueryFallbackParams', { defaultValue: 'SQL query (fallback, with ${param.x}/${field} placeholders)' }),
          rowLimit: t('props.list.maxEntries', { defaultValue: 'Max. entries' }),
          rowLimitPlaceholder: '100',
          selectionSource: t('props.common.selectionSourceGlobalPlaceholders', { defaultValue: 'Selection source (global variable for query placeholders)' })
        }}
      >
        <MappingListPicker
          value={mappingListId}
          onChange={id => update('mappingListId', id)}
          label={t('list.mappingList', { defaultValue: 'Mapping list (shows its entries)' })}
          noneText={t('list.mappingListNone', { defaultValue: '-- none (use a query) --' })}
          hint={t('list.mappingListHelp', {
            defaultValue:
              'Rows come from the list itself - no data source needed. Templates use ${sourceValue}, ${displayValue} and ${textValue}; icon and icon colour of each entry are shown automatically. Set, this wins over the queries below.'
          })}
        />
      </DataSourceSection>
      <PropSection
        id="list.fields"
        defaultOpen
        icon={<Type />}
        title={t('props.panel.content', { defaultValue: 'Content' })}
        summary={[props.titleTemplate, props.valueTemplate].filter(Boolean).join(' · ')}
      >
        <PropTitleSlot />
        <PropField label={t('props.list.titleTemplate', { defaultValue: 'Title template (e.g. ${customer_name})' })}>
          <BindingInput value={props.titleTemplate || ''} onChange={next => update('titleTemplate', next)} />
        </PropField>
        <PropField label={t('props.list.subtitleTemplate', { defaultValue: 'Subtitle template (e.g. ${product} - ${city})' })}>
          <BindingInput value={props.subtitleTemplate || ''} onChange={next => update('subtitleTemplate', next)} />
        </PropField>
        <PropField label={t('props.list.valueTemplate', { defaultValue: 'Value template on the right (e.g. ${amount} ${currency})' })}>
          <BindingInput value={props.valueTemplate || ''} onChange={next => update('valueTemplate', next)} />
        </PropField>
        <PropField label={t('props.common.emptyText', { defaultValue: 'Empty text' })}>
          <BindingInput
            value={props.emptyText || ''}
            placeholder={t('props.common.noEntries', { defaultValue: 'No entries' })}
            onChange={next => update('emptyText', next)}
          />
        </PropField>
      </PropSection>
      <PropSection
        id="list.appearance"
        icon={<Palette />}
        title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
        summary={[
          layout === 'chips' ? t('props.list.layoutChips', { defaultValue: 'Chips side by side' }) : t('props.list.layoutRows', { defaultValue: 'Rows' }),
          props.toneField
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <PropField label={t('props.list.layout', { defaultValue: 'Layout' })}>
          <select value={layout} onChange={event => update('layout', event.target.value)}>
            <option value="rows">{t('props.list.layoutRows', { defaultValue: 'Rows' })}</option>
            <option value="chips">{t('props.list.layoutChips', { defaultValue: 'Chips side by side' })}</option>
          </select>
        </PropField>
        <PropField label={t('props.list.toneField', { defaultValue: 'Severity field (optional)' })}>
          <input type="text" value={props.toneField || ''} placeholder="severity" onChange={event => update('toneField', event.target.value)} />
        </PropField>
        <ToggleField
          label={t('props.list.dividers', { defaultValue: 'Divider lines between rows' })}
          checked={props.showDividers !== 'false'}
          onChange={checked => update('showDividers', checked ? 'true' : 'false')}
        />
        <ToggleField
          label={t('props.list.wrap', { defaultValue: 'Wrap long texts' })}
          checked={props.wrap === 'true'}
          onChange={checked => update('wrap', checked ? 'true' : 'false')}
        />
      </PropSection>
      <PropSection
        id="list.link"
        icon={<Link2 />}
        title={t('props.list.sectionClick', { defaultValue: 'Row click' })}
        summary={pageLinkSummary(props.link) || t('props.list.summarySelects', { defaultValue: 'Sets the selection' })}
      >
        <p className="apb-prop-note">
          {t('props.list.clickNote', { defaultValue: 'A click on a row sets the selection and fires "row-selected"; other widgets can react to it.' })}
        </p>
        <PageLinkEditor
          label={t('props.list.linkTarget', { defaultValue: 'Row also opens page (optional)' })}
          value={props.link || ''}
          onChange={json => update('link', json)}
        />
      </PropSection>
    </>
  );
};
