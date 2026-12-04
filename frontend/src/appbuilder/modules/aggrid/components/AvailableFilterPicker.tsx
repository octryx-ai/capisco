import type { TFunction } from 'i18next';
import React from 'react';
import { Plus } from 'lucide-react';
import { SavedFilterSet, FilterTag, FilterOperator } from '../shared/types';

interface AvailableFilterPickerProps {
  availableFilters: FilterTag[];
  t: TFunction<'translation', undefined>;
  workingFilterSet: SavedFilterSet;
  newFilterOperator: FilterOperator;
  setNewFilterOperator: React.Dispatch<React.SetStateAction<FilterOperator>>;
  getFilterSymbol: (filterType?: string) => string;
  addActiveFilter: (filter: FilterTag) => void;
}

export function AvailableFilterPicker({
  availableFilters,
  t,
  workingFilterSet,
  newFilterOperator,
  setNewFilterOperator,
  getFilterSymbol,
  addActiveFilter
}: AvailableFilterPickerProps) {
  return (
    <>
      {/* Add from active filters section - with operator selector */}
      {availableFilters.length > 0 && (
        <div style={{ marginBottom: '16px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '8px'
            }}
          >
            <h4 style={{ margin: 0, fontSize: '16px' }}>{t('table.addActiveFilters', { defaultValue: 'Add the active filters' })}</h4>

            {/* Add operator selector if we have filters */}
            {workingFilterSet.filters.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <span style={{ marginRight: '8px', fontSize: '14px' }}>{t('filterSets.operatorColon', { defaultValue: 'Operator:' })}</span>
                <select
                  value={newFilterOperator}
                  onChange={e => setNewFilterOperator(e.target.value as FilterOperator)}
                  style={{
                    padding: '4px 8px',
                    border: '1px solid var(--apb-border)',
                    borderRadius: 'var(--apb-radius-sm)',
                    fontSize: '14px',
                    backgroundColor:
                      newFilterOperator === FilterOperator.OR ? 'color-mix(in srgb, var(--cs-warn) 14%, var(--apb-surface))' : 'var(--cs-accent-soft)',
                    color: 'color-mix(in srgb, var(--cs-danger) 75%, var(--apb-heading))'
                  }}
                >
                  <option value={FilterOperator.AND}>{t('table.and', { defaultValue: 'AND' })}</option>
                  <option value={FilterOperator.OR}>{t('table.or', { defaultValue: 'OR' })}</option>
                </select>
              </div>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              padding: '8px',
              color: 'var(--apb-heading)',
              backgroundColor: 'var(--apb-surface-sunken)',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)'
            }}
          >
            {availableFilters.map((filter, index) => {
              // Format the display value for the button
              let displayValue = '';

              if (filter.filterType === 'inRange' && typeof filter.value === 'object') {
                if (filter.value.from && filter.value.to) {
                  displayValue = `${filter.value.from} <> ${filter.value.to}`;
                } else if (filter.value.from) {
                  displayValue = `> ${filter.value.from}`;
                } else if (filter.value.to) {
                  displayValue = `< ${filter.value.to}`;
                }
              } else {
                displayValue = `${getFilterSymbol(filter.filterType)} ${filter.value?.toString() || ''}`;
              }

              return (
                <button
                  key={index}
                  onClick={() => addActiveFilter(filter)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '4px 8px',
                    backgroundColor: 'color-mix(in srgb, var(--cs-accent) 16%, var(--apb-surface))',
                    color: 'color-mix(in srgb, var(--cs-accent) 70%, var(--apb-heading))',
                    border: '1px solid color-mix(in srgb, var(--cs-accent) 38%, var(--apb-surface))',
                    borderRadius: 'var(--apb-radius-sm)',
                    cursor: 'pointer',
                    fontSize: '14px'
                  }}
                >
                  <Plus size={14} style={{ marginRight: '4px' }} />
                  {filter.columnDisplayName}: {displayValue}
                </button>
              );
            })}

            {availableFilters.length === 0 && (
              <div style={{ color: 'var(--apb-muted)', padding: '4px' }}>
                {t('table.noFurtherActiveFilters', { defaultValue: 'No further active filters present' })}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
