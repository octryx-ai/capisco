import type { TFunction } from 'i18next';
import React from 'react';
import { Plus } from 'lucide-react';
import { SavedFilterSet, FilterOperator } from '../shared/types';

interface NewFilterFieldsProps {
  t: TFunction<'translation', undefined>;
  workingFilterSet: SavedFilterSet;
  newFilterOperator: FilterOperator;
  setNewFilterOperator: React.Dispatch<React.SetStateAction<FilterOperator>>;
  newFilterColumn: string;
  setNewFilterColumn: React.Dispatch<React.SetStateAction<string>>;
  setNewFilterType: React.Dispatch<React.SetStateAction<string>>;
  setNewFilterValue: React.Dispatch<React.SetStateAction<string>>;
  columns: string[];
  newFilterType: string;
  columnDataTypes: Record<string, string>;
  newFilterValue: string;
  newFilterValueTo: string;
  setNewFilterValueTo: React.Dispatch<React.SetStateAction<string>>;
  addFilter: () => void;
}

export function NewFilterFields({
  t,
  workingFilterSet,
  newFilterOperator,
  setNewFilterOperator,
  newFilterColumn,
  setNewFilterColumn,
  setNewFilterType,
  setNewFilterValue,
  columns,
  newFilterType,
  columnDataTypes,
  newFilterValue,
  newFilterValueTo,
  setNewFilterValueTo,
  addFilter
}: NewFilterFieldsProps) {
  return (
    <div style={{ marginBottom: '16px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '8px'
        }}
      >
        <h4 style={{ margin: 0, fontSize: '16px' }}>{t('table.addNewFilter', { defaultValue: 'Add a new filter' })}</h4>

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
          padding: '12px',
          color: 'var(--apb-heading)',
          backgroundColor: 'var(--apb-surface-sunken)',
          border: '1px solid var(--apb-border)',
          borderRadius: 'var(--apb-radius-sm)'
        }}
      >
        <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: '12px', display: 'block', marginBottom: '4px' }}>{t('widget.column', { defaultValue: 'Column' })}</label>
            <select
              value={newFilterColumn}
              onChange={e => {
                setNewFilterColumn(e.target.value);
                setNewFilterType('equals');
                setNewFilterValue('');
              }}
              style={{
                width: '100%',
                padding: '6px',
                border: '1px solid var(--apb-border)',
                borderRadius: 'var(--apb-radius-sm)',
                fontSize: '14px'
              }}
            >
              <option value="">{t('table.chooseColumn', { defaultValue: '-- choose a column --' })}</option>
              {columns
                .filter(col => !workingFilterSet.filters.some(f => f.column === col))
                .map(col => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
            </select>
          </div>

          <div style={{ flex: 1 }}>
            <label style={{ fontSize: '12px', display: 'block', marginBottom: '4px' }}>{t('filterSets.filterType', { defaultValue: 'Filter type' })}</label>
            <select
              value={newFilterType}
              onChange={e => setNewFilterType(e.target.value)}
              style={{
                width: '100%',
                padding: '6px',
                border: '1px solid var(--apb-border)',
                borderRadius: 'var(--apb-radius-sm)',
                fontSize: '14px'
              }}
              disabled={!newFilterColumn}
            >
              <option value="equals">{t('table.op.equals', { defaultValue: 'Equals' })}</option>
              <option value="notEqual">{t('table.op.notEquals', { defaultValue: 'Does not equal' })}</option>
              <option value="contains">{t('table.op.contains', { defaultValue: 'Contains' })}</option>
              <option value="startsWith">{t('table.op.startsWith', { defaultValue: 'Starts with' })}</option>
              <option value="endsWith">{t('table.op.endsWith', { defaultValue: 'Ends with' })}</option>
              <option value="greaterThan">{t('table.op.greaterThan', { defaultValue: 'Greater than' })}</option>
              <option value="lessThan">{t('table.op.lessThan', { defaultValue: 'Less than' })}</option>
              <option value="inRange">{t('table.op.between', { defaultValue: 'Between' })}</option>
            </select>
          </div>

          <div style={{ flex: 1 }}>
            <label style={{ fontSize: '12px', display: 'block', marginBottom: '4px' }}>{t('widget.value', { defaultValue: 'Value' })}</label>
            <input
              type={columnDataTypes[newFilterColumn] === 'number' ? 'number' : 'text'}
              value={newFilterValue}
              onChange={e => setNewFilterValue(e.target.value)}
              placeholder={t('table.filterValue', { defaultValue: 'Filter value' })}
              style={{
                width: '100%',
                padding: '6px',
                border: '1px solid var(--apb-border)',
                borderRadius: 'var(--apb-radius-sm)',
                fontSize: '14px'
              }}
              disabled={!newFilterColumn}
            />
          </div>

          {newFilterType === 'inRange' && (
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '12px', display: 'block', marginBottom: '4px' }}>{t('table.valueTo', { defaultValue: 'Value to' })}</label>
              <input
                type={columnDataTypes[newFilterColumn] === 'number' ? 'number' : 'text'}
                value={newFilterValueTo}
                onChange={e => setNewFilterValueTo(e.target.value)}
                placeholder={t('table.valueTo', { defaultValue: 'Value to' })}
                style={{
                  width: '100%',
                  padding: '6px',
                  border: '1px solid var(--apb-border)',
                  borderRadius: 'var(--apb-radius-sm)',
                  fontSize: '14px'
                }}
                disabled={!newFilterColumn}
              />
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={addFilter}
            disabled={!newFilterColumn || !newFilterValue}
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '6px 12px',
              backgroundColor: newFilterColumn && newFilterValue ? 'var(--cs-accent)' : 'var(--apb-surface-alt)',
              color: newFilterColumn && newFilterValue ? 'var(--cs-on-accent, #fff)' : 'var(--apb-muted)',
              border: 'none',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: newFilterColumn && newFilterValue ? 'pointer' : 'not-allowed',
              fontSize: '14px'
            }}
          >
            <Plus size={16} style={{ marginRight: '4px' }} />
            {t('table.addFilter', { defaultValue: 'Add the filter' })}
          </button>
        </div>
      </div>
    </div>
  );
}
