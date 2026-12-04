import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { PropGroup, ToggleField } from '../../../../../components/props';
import { parseFieldList } from '../../../utils/filterFields';

export interface FilterScope {
  component: any;
  containerId: string;
  onUpdateComponent: (id: string, containerId: string, updates: any) => void;
  columnConfigs: Record<string, any>;
  columnLabel: (field: string) => string;
}

/**
 * The filter bar for end users and which fields it offers - independent of
 * the visible table columns. Same writes as before: showFilterPanel /
 * compactFilters as 'true'/'false', filterableFields as a JSON list (explicit
 * mode) or allowFilter per column config.
 */
export const FilterEligibility: React.FC<FilterScope & { sourceFields: string[]; filterableColumns: string[] }> = ({
  component,
  containerId,
  onUpdateComponent,
  columnConfigs,
  columnLabel,
  sourceFields,
  filterableColumns
}) => {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const props = component.properties || {};
  const write = (properties: Record<string, unknown>) => onUpdateComponent(component.id, containerId, { properties });
  const explicit = parseFieldList(props.filterableFields) !== null;
  const shown = sourceFields.filter(field => !search || `${field} ${columnLabel(field)}`.toLowerCase().includes(search.toLowerCase()));
  const toggleField = (field: string, checked: boolean) => {
    const allow = parseFieldList(component.properties?.filterableFields);
    const properties = { ...component.properties };
    if (allow !== null) properties.filterableFields = JSON.stringify(checked ? [...new Set([...allow, field])] : allow.filter(c => c !== field));
    else properties.columnConfigs = JSON.stringify({ ...columnConfigs, [field]: { ...columnConfigs[field], allowFilter: checked } });
    write(properties);
  };

  return (
    <>
      <PropGroup title={t('props.aggrid.filterBarGroup', { defaultValue: 'Filter bar' })}>
        <ToggleField
          label={t('filter.showPanel', { defaultValue: 'Show filter bar' })}
          hint={t('editor.showFilterPanelHelp', {
            defaultValue: 'In the editor the panel (filter tabs, system filters, mode) is always visible. On the published page it stays hidden by default.'
          })}
          checked={props.showFilterPanel === 'true'}
          onChange={checked => write({ ...component.properties, showFilterPanel: String(checked) })}
        />
        <ToggleField
          label={t('filter.compactPanel', { defaultValue: 'Collapsible filter bar (active filters stay visible)' })}
          checked={props.compactFilters === 'true'}
          onChange={checked => write({ ...component.properties, compactFilters: String(checked) })}
        />
      </PropGroup>

      <PropGroup title={t('filter.eligibilityTitle', { defaultValue: 'Available filter fields' })}>
        <p className="apb-prop-field__hint">
          {t('filter.eligibilityHelp', {
            defaultValue:
              'Independent of visible table columns. Existing filter definitions remain available, including hidden fields. Only existing source fields are used.'
          })}
        </p>
        <ToggleField
          label={t('filter.explicitList', { defaultValue: 'Choose filter fields explicitly' })}
          checked={explicit}
          onChange={checked => write({ ...component.properties, filterableFields: checked ? JSON.stringify(filterableColumns) : '' })}
        />
        {sourceFields.length > 0 && (
          <>
            <div className="apb-grid-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={e => setSearch(e.target.value)}
                aria-label={t('props.filters.searchColumns', { defaultValue: 'Search columns' })}
                placeholder={t('props.filters.searchColumns', { defaultValue: 'Search columns' })}
              />
            </div>
            <div className="apb-grid-cols apb-grid-checklist">
              {shown.map(field => (
                <label key={field} className="apb-grid-check apb-grid-checklist__item">
                  <input type="checkbox" checked={filterableColumns.includes(field)} onChange={e => toggleField(field, e.target.checked)} />
                  <span>{columnLabel(field)}</span>
                  {columnConfigs[field]?.hidden === true && (
                    <span className="apb-grid-col__meta">{t('filter.hiddenColumn', { defaultValue: 'Hidden in table' })}</span>
                  )}
                </label>
              ))}
            </div>
          </>
        )}
      </PropGroup>
    </>
  );
};
