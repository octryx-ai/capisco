import React, { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { PropField, PropGroup, PropRow, ToggleField } from '../../../../../components/props';
import type { ColumnFilter, RequiredFilterMode } from '../../../shared/types';
import { ColumnTypeBadge } from '../columns/ColumnTypeBadge';
import { operatorsForType, readList } from './filterOperators';
import type { FilterScope } from './FilterEligibility';

/**
 * The filters a user fills in at runtime (properties.filters): which are
 * active, which are required, their label - plus how required filters are
 * enforced. Same JSON as before.
 */
export const StandardFilters: React.FC<FilterScope & { filterableColumns: string[]; typeOf: (column: string) => string }> = ({
  component,
  containerId,
  onUpdateComponent,
  columnLabel,
  filterableColumns,
  typeOf
}) => {
  const { t } = useTranslation();
  const listId = useId();
  const [newColumn, setNewColumn] = useState('');
  const props = component.properties || {};
  const filters = readList<ColumnFilter>(props.filters);
  const writeFilters = (next: ColumnFilter[]) =>
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, filters: JSON.stringify(next) } });
  const updateFilter = (index: number, partial: Partial<ColumnFilter>) => {
    const next = [...readList<ColumnFilter>(component.properties?.filters)];
    next[index] = { ...next[index], ...partial };
    writeFilters(next);
  };
  const removeFilter = (index: number) => {
    const next = [...readList<ColumnFilter>(component.properties?.filters)];
    next.splice(index, 1);
    writeFilters(next);
  };
  const requiredMode: RequiredFilterMode = (props.requiredFilterMode as RequiredFilterMode) || 'all';

  return (
    <PropGroup title={t('props.table.defaultFilters', { defaultValue: 'Default filters' })}>
      <PropRow cols={2}>
        <PropField label={t('props.aggrid.requiredMode', { defaultValue: 'Required filters' })}>
          <select
            value={requiredMode}
            onChange={e =>
              onUpdateComponent(component.id, containerId, {
                properties: { ...component.properties, requiredFilterMode: (e.target.value as RequiredFilterMode) || 'all' }
              })
            }
          >
            <option value="any">{t('props.filters.singleMandatory', { defaultValue: 'Single mandatory' })}</option>
            <option value="all">{t('props.filters.allMandatory', { defaultValue: 'All mandatory' })}</option>
          </select>
        </PropField>
        <ToggleField
          label={t('props.filters.enforce', { defaultValue: 'Enforce' })}
          checked={props.enforceRequiredFilters !== 'false'}
          onChange={checked =>
            onUpdateComponent(component.id, containerId, { properties: { ...component.properties, enforceRequiredFilters: checked ? 'true' : 'false' } })
          }
        />
      </PropRow>

      {filters.length > 0 ? (
        <div className="apb-grid-cols">
          {filters.map((filter, index) => {
            const type = typeOf(filter.column);
            const hasValue = filter.value !== undefined && filter.value !== null && filter.value !== '';
            const operator =
              operatorsForType(type, t as any).find(option => option.value === filter.operator)?.label || String(filter.operator || '').replace(/_/g, ' ');
            return (
              <div key={index} className="apb-grid-col apb-standard-filter">
                <div className="apb-grid-col__head apb-grid-filter__head">
                  <ColumnTypeBadge type={type} />
                  <span className="apb-grid-col__text apb-grid-static">
                    <span className="apb-grid-col__name" title={columnLabel(filter.column)}>
                      {columnLabel(filter.column)}
                    </span>
                    {(operator || hasValue) && (
                      <span className="apb-grid-col__label">
                        {operator && <span>{operator}</span>}
                        {operator && hasValue && ' '}
                        {hasValue && <span>{String(filter.value)}</span>}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    className="apb-props-iconbutton"
                    onClick={() => removeFilter(index)}
                    title={t('props.table.removeFilter', { defaultValue: 'Remove the filter' })}
                    aria-label={`${t('props.table.removeFilter', { defaultValue: 'Remove the filter' })}: ${columnLabel(filter.column)}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="apb-grid-filter__body">
                  {/* Display name of the filter (rename) - appears in the filter bar */}
                  <input
                    type="text"
                    value={filter.label ?? ''}
                    aria-label={t('props.filters.fallbackLabel', { defaultValue: 'Label (default: {{column}})', column: columnLabel(filter.column) })}
                    placeholder={t('props.filters.fallbackLabel', { defaultValue: 'Label (default: {{column}})', column: filter.column })}
                    onChange={e => updateFilter(index, { label: e.target.value || undefined })}
                  />
                  <label className="apb-grid-check">
                    <input type="checkbox" checked={filter.enabled !== false} onChange={e => updateFilter(index, { enabled: e.target.checked })} />
                    {t('builder.activeBadge', { defaultValue: 'Active' })}
                  </label>
                  <label className="apb-grid-check">
                    <input type="checkbox" checked={filter.required === true} onChange={e => updateFilter(index, { required: e.target.checked })} />
                    {t('componentProps.property.table.required', { defaultValue: 'Required' })}
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="apb-prop-note">{t('props.table.noDefaultFilters', { defaultValue: 'No default filters defined' })}</p>
      )}

      <PropField
        label={t('props.aggrid.addFilterColumn', { defaultValue: 'Add a filter for column' })}
        hint={t('props.filters.operatorAtRuntime', { defaultValue: 'The operator is chosen by the user at runtime.' })}
      >
        <input
          list={listId}
          value={newColumn}
          onChange={e => setNewColumn(e.target.value)}
          placeholder={t('props.filters.chooseOrSearchColumn', { defaultValue: 'Choose or search a column...' })}
        />
      </PropField>
      <datalist id={listId}>
        {filterableColumns.map(column => (
          <option key={column} value={column}>
            {columnLabel(column)} ({typeOf(column)})
          </option>
        ))}
      </datalist>
      <div>
        <button
          type="button"
          className="apb-grid-btn apb-prop-button"
          disabled={!newColumn}
          onClick={() => {
            if (!newColumn) return;
            // Values in templates are optional/empty; the user can mark single filters as required.
            writeFilters([
              ...readList<ColumnFilter>(component.properties?.filters),
              { column: newColumn, operator: '', value: '', enabled: true, required: false }
            ]);
            setNewColumn('');
          }}
        >
          <Plus size={14} aria-hidden="true" /> {t('props.filters.addFilter', { defaultValue: 'Add filter' })}
        </button>
      </div>
    </PropGroup>
  );
};
