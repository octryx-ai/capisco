import React from 'react';
import { Filter, MousePointerClick, Table2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { JsonListEditor, PropField, PropSection, PropTitleSlot } from '../../components/props';
import { parseJsonList } from '../../components/props/list/jsonList';
import { FilterEntryChoices } from './properties/FilterEntryChoices';
import { TableTargetFields } from './properties/TableTargetFields';

/**
 * Filter bar: the mode, then either the page filters it publishes as
 * ${filter.<name>} or the table whose shared filters and views it shows.
 */
export const FilterBarProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const update = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const mode = p.displayMode || 'fields';
  const modeLabel: Record<string, string> = {
    fields: t('filterBarPresentation.filterFields', { defaultValue: 'Page filters · Fields' }),
    pills: t('filterBarPresentation.filterPills', { defaultValue: 'Page filters · Choices' }),
    search: t('filterBarPresentation.filterSearch', { defaultValue: 'Search field (filters while typing)' }),
    table: t('props.filterbar.modeTable', { defaultValue: 'Table filters · Shared filters and views' })
  };
  const list = parseJsonList(p.filters || '');
  const filtersSummary = list.invalid
    ? t('props.common.jsonUnreadable', { defaultValue: 'JSON cannot be read' })
    : list.rows
        .map(row => row.name)
        .filter(Boolean)
        .join(', ') || t('props.filterbar.noFilters', { defaultValue: 'No filters defined.' });

  return (
    <>
      <PropSection
        id="filterbar.mode"
        defaultOpen
        icon={mode === 'table' ? <Table2 /> : <Filter />}
        title={t('filterBarPresentation.filterPresentation', { defaultValue: 'Filter mode' })}
        summary={mode === 'table' ? [modeLabel.table, p.targetComponentId].filter(Boolean).join(' · ') : modeLabel[mode] || mode}
      >
        <PropField label={t('filterBarPresentation.filterPresentation', { defaultValue: 'Filter mode' })}>
          <select value={mode} onChange={event => update('displayMode', event.target.value)}>
            {Object.entries(modeLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
            {!modeLabel[mode] && <option value={mode}>{mode}</option>}
          </select>
        </PropField>
        {mode === 'table' && <TableTargetFields p={p} update={update} />}
        <PropTitleSlot />
      </PropSection>
      {mode !== 'table' && (
        <>
          <PropSection
            id="filterbar.filters"
            defaultOpen={list.rows.length === 0}
            icon={<Filter />}
            title={t('props.filterbar.filters', { defaultValue: 'Filters' })}
            summary={filtersSummary}
          >
            <JsonListEditor
              label={t('props.filterbar.filters', { defaultValue: 'Filters' })}
              value={p.filters || ''}
              onChange={json => update('filters', json)}
              hint={t('props.filterbar.publishHint', { defaultValue: 'Each filter publishes ${filter.<name>} for the queries of the other widgets.' })}
              newRow={() => ({ name: '', label: '', type: 'text' })}
              rowsOpen={false}
              rowTitle={row => String(row.label || row.name || '')}
              columns={[
                { key: 'name', label: t('props.panel.colName', { defaultValue: 'Name' }), placeholder: 'name', omitEmpty: true },
                { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }), omitEmpty: true },
                {
                  key: 'type',
                  label: t('props.panel.colType', { defaultValue: 'Type' }),
                  type: 'select',
                  options: [
                    { value: 'text', label: t('props.common.typeText', { defaultValue: 'Text' }) },
                    { value: 'number', label: t('props.common.typeNumber', { defaultValue: 'Number' }) },
                    { value: 'date', label: t('props.common.typeDate', { defaultValue: 'Date' }) },
                    { value: 'select', label: t('props.filterbar.typeSelection', { defaultValue: 'Selection' }) }
                  ]
                },
                {
                  key: 'optionsSource',
                  label: t('props.filterbar.optionsSource', { defaultValue: 'Options from' }),
                  type: 'select',
                  omitEmpty: true,
                  hidden: row => row.type !== 'select',
                  options: [
                    { value: '', label: t('props.filterbar.optionsFromList', { defaultValue: 'Options from the list below' }) },
                    { value: 'tenants', label: t('props.filterbar.optionsTenants', { defaultValue: 'Tenants the user may see' }) }
                  ]
                },
                {
                  key: 'required',
                  label: t('props.filterbar.selectionRequired', { defaultValue: 'Selection required' }),
                  type: 'checkbox',
                  hidden: row => row.type !== 'select'
                }
              ]}
              renderRowExtras={(row, _index, rowUpdate) => <FilterEntryChoices row={row} update={rowUpdate} />}
            />
          </PropSection>
          <PropSection
            id="filterbar.apply"
            icon={<MousePointerClick />}
            title={t('props.filterbar.sectionApply', { defaultValue: 'Apply' })}
            summary={p.applyLabel || t('filterbar.apply', { defaultValue: 'Apply' })}
          >
            <PropField label={t('props.filterbar.buttonLabel', { defaultValue: 'Button label' })}>
              <input
                type="text"
                value={p.applyLabel || ''}
                placeholder={t('filterbar.apply', { defaultValue: 'Apply' })}
                onChange={event => update('applyLabel', event.target.value)}
              />
            </PropField>
            <PropField
              label={t('props.filterbar.actionButtons', { defaultValue: 'Apply and Reset buttons' })}
              hint={t('props.filterbar.actionButtonsHint', {
                defaultValue: 'Automatic: hidden when every field is a dropdown, because dropdowns apply at once.'
              })}
            >
              <select value={p.actionButtons || 'auto'} onChange={event => update('actionButtons', event.target.value)}>
                <option value="auto">{t('props.filterbar.actionButtonsAuto', { defaultValue: 'Automatic' })}</option>
                <option value="always">{t('props.filterbar.actionButtonsAlways', { defaultValue: 'Always shown' })}</option>
              </select>
            </PropField>
            <p className="apb-prop-note">
              {t('props.filterbar.usageHint', {
                defaultValue:
                  'Use ${filter.<name>} in the queries of other widgets. They reload when a dropdown changes and when "Apply" is pressed. A default is applied every time the page is opened; the user can always change it, including back to "All".'
              })}
            </p>
          </PropSection>
        </>
      )}
    </>
  );
};
