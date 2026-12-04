import { AvailableFilterPicker } from './AvailableFilterPicker';
import { FilterSetItemsTable } from './FilterSetItemsTable';
import { NewFilterFields } from './NewFilterFields';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Save, Filter } from 'lucide-react';
import { SavedFilterSet, SavedFilterItem, FilterTag, FilterOperator } from '../shared/types';
import { translate } from '../../../utils/translate';

interface FilterSetBuilderProps {
  filterSet: SavedFilterSet;
  activeFilters: FilterTag[];
  columns: string[]; // Available columns
  columnDataTypes: Record<string, string>; // Column data types
  onSave: (updatedFilterSet: SavedFilterSet) => void;
  onCancel: () => void;
}

export const FilterSetBuilder: React.FC<FilterSetBuilderProps> = ({ filterSet, activeFilters, columns, columnDataTypes, onSave, onCancel }) => {
  const { t, i18n } = useTranslation();
  // Create a working copy of the filter set to modify
  const [workingFilterSet, setWorkingFilterSet] = useState<SavedFilterSet>({ ...filterSet });
  const [newFilterColumn, setNewFilterColumn] = useState<string>('');
  const [newFilterType, setNewFilterType] = useState<string>('equals');
  const [newFilterValue, setNewFilterValue] = useState<string>('');
  const [newFilterValueTo, setNewFilterValueTo] = useState<string>('');
  const [newFilterOperator, setNewFilterOperator] = useState<FilterOperator>(FilterOperator.AND);

  // Initialize available columns that aren't already in the filter set
  const [availableFilters, setAvailableFilters] = useState<FilterTag[]>([]);

  // Initialize available columns from active filters
  useEffect(() => {
    setAvailableFilters(activeFilters.filter(filter => !workingFilterSet.filters.some(existingFilter => existingFilter.column === filter.column)));
  }, [activeFilters, workingFilterSet.filters]);

  // Add a new filter to the working set with operator
  const addFilter = () => {
    if (!newFilterColumn) return;

    // Find the data type for the selected column
    const dataType = columnDataTypes[newFilterColumn] || 'string';

    let newFilter: SavedFilterItem;

    if (newFilterType === 'inRange') {
      newFilter = {
        column: newFilterColumn,
        type: dataType,
        filterType: newFilterType,
        value: { from: newFilterValue, to: newFilterValueTo },
        valueFrom: newFilterValue,
        valueTo: newFilterValueTo,
        operator: newFilterOperator // Add operator
      };
    } else {
      newFilter = {
        column: newFilterColumn,
        type: dataType,
        filterType: newFilterType,
        value: newFilterValue,
        operator: newFilterOperator // Add operator
      };
    }

    setWorkingFilterSet({
      ...workingFilterSet,
      filters: [...workingFilterSet.filters, newFilter]
    });

    // Reset form
    setNewFilterColumn('');
    setNewFilterType('equals');
    setNewFilterValue('');
    setNewFilterValueTo('');
    // Keep last operator as default for next filter
  };

  // Add filter from active filters - with operator
  const addActiveFilter = (filter: FilterTag) => {
    // Handle different filter types
    let newFilter: SavedFilterItem;

    if (filter.filterType === 'inRange' && typeof filter.value === 'object') {
      // Handle range filters
      newFilter = {
        column: filter.column,
        type: filter.type,
        filterType: 'inRange',
        value: filter.value,
        valueFrom: filter.value.from,
        valueTo: filter.value.to,
        operator: newFilterOperator // Add operator
      };
    } else {
      // Handle regular filters
      newFilter = {
        column: filter.column,
        type: filter.type,
        filterType: filter.filterType || 'equals',
        value: filter.value,
        operator: newFilterOperator // Add operator
      };
    }

    setWorkingFilterSet({
      ...workingFilterSet,
      filters: [...workingFilterSet.filters, newFilter]
    });

    // Remove from available filters
    setAvailableFilters(availableFilters.filter(f => f.column !== filter.column));
  };

  // Remove a filter
  const removeFilter = (index: number) => {
    const removedFilter = workingFilterSet.filters[index];

    // Check if this filter exists in current active filters
    const matchingActiveFilter = activeFilters.find(f => f.column === removedFilter.column);
    if (matchingActiveFilter) {
      // Add back to available filters
      setAvailableFilters([...availableFilters, matchingActiveFilter]);
    }

    // Remove from working set
    const updatedFilters = [...workingFilterSet.filters];
    updatedFilters.splice(index, 1);
    setWorkingFilterSet({ ...workingFilterSet, filters: updatedFilters });
  };

  // Move a filter up or down in the list
  const moveFilter = (index: number, direction: 'up' | 'down') => {
    if ((direction === 'up' && index === 0) || (direction === 'down' && index === workingFilterSet.filters.length - 1)) {
      return; // Can't move beyond boundaries
    }

    const updatedFilters = [...workingFilterSet.filters];
    const swapIndex = direction === 'up' ? index - 1 : index + 1;

    // Swap positions
    [updatedFilters[index], updatedFilters[swapIndex]] = [updatedFilters[swapIndex], updatedFilters[index]];

    setWorkingFilterSet({ ...workingFilterSet, filters: updatedFilters });
  };

  // Format filter value for display - improved for handling range filters
  const formatFilterValue = (filter: SavedFilterItem): string => {
    const { type, value, filterType } = filter;

    if (value === null || value === undefined) {
      return translate('widget.emptyValue', 'Empty');
    }

    // Handle range filters (between)
    if (filterType === 'inRange') {
      const fromValue = filter.valueFrom || (typeof value === 'object' && value.from);
      const toValue = filter.valueTo || (typeof value === 'object' && value.to);

      if (fromValue && toValue) {
        if (type === 'date' || type === 'datetime' || type === 'timestamp') {
          try {
            const fromDate = new Date(fromValue);
            const toDate = new Date(toValue);
            // Use correct literal types for DateTimeFormatOptions
            const options =
              type === 'date'
                ? { day: '2-digit' as const, month: '2-digit' as const, year: 'numeric' as const }
                : { day: '2-digit' as const, month: '2-digit' as const, year: 'numeric' as const, hour: '2-digit' as const, minute: '2-digit' as const };

            return `${fromDate.toLocaleDateString(i18n?.resolvedLanguage || i18n?.language, options)} <> ${toDate.toLocaleDateString(i18n?.resolvedLanguage || i18n?.language, options)}`;
          } catch (e) {
            console.error('Error formatting date range:', e);
          }
        }

        return `${fromValue} <> ${toValue}`;
      } else if (fromValue) {
        return `> ${fromValue}`;
      } else if (toValue) {
        return `< ${toValue}`;
      }
    }

    // Format date values
    if ((type === 'date' || type === 'datetime' || type === 'timestamp') && value) {
      try {
        const date = new Date(value);
        if (!isNaN(date.getTime())) {
          // Use correct literal types for DateTimeFormatOptions
          const options =
            type === 'date'
              ? { day: '2-digit' as const, month: '2-digit' as const, year: 'numeric' as const }
              : { day: '2-digit' as const, month: '2-digit' as const, year: 'numeric' as const, hour: '2-digit' as const, minute: '2-digit' as const };

          return `${getFilterSymbol(filterType)} ${date.toLocaleDateString(i18n?.resolvedLanguage || i18n?.language, options)}`;
        }
      } catch (e) {
        console.error('Error formatting date:', e);
      }
    }

    // Handle different filter types with intuitive symbols
    return `${getFilterSymbol(filterType)} ${value}`;
  };

  // Helper function to convert filter types to intuitive symbols
  const getFilterSymbol = (filterType?: string): string => {
    if (!filterType) return '';

    switch (filterType) {
      case 'equals':
        return '=';
      case 'notEqual':
        return '≠';
      case 'contains':
        return '∋';
      case 'startsWith':
        return '↱';
      case 'endsWith':
        return '↰';
      case 'greaterThan':
        return '>';
      case 'lessThan':
        return '<';
      case 'inRange':
        return '<>';
      default:
        return filterType;
    }
  };

  // Update operator for a specific filter
  const updateFilterOperator = (index: number, operator: FilterOperator) => {
    const updatedFilters = [...workingFilterSet.filters];
    updatedFilters[index] = {
      ...updatedFilters[index],
      operator
    };
    setWorkingFilterSet({
      ...workingFilterSet,
      filters: updatedFilters
    });
  };

  // Handle save
  const handleSave = () => {
    // Update timestamp
    const updatedFilterSet = {
      ...workingFilterSet,
      updatedAt: new Date().toISOString()
    };
    onSave(updatedFilterSet);
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 1000
      }}
    >
      <div
        style={{
          backgroundColor: 'var(--apb-surface)',
          borderRadius: 'var(--apb-radius)',
          width: '100%',
          maxWidth: '800px',
          maxHeight: '90vh',
          padding: '20px',
          boxShadow: 'var(--apb-shadow-float)',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px'
          }}
        >
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600, display: 'flex', alignItems: 'center' }}>
            <Filter size={20} style={{ marginRight: '8px' }} />
            {t('filterSets.editTitle', { defaultValue: 'Edit filter set: {{name}}', name: workingFilterSet.name })}
          </h3>
          <button
            onClick={onCancel}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              color: 'var(--apb-muted)'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Filter set properties */}
        <div style={{ marginBottom: '16px' }}>
          <div style={{ marginBottom: '12px' }}>
            <label
              style={{
                display: 'block',
                fontSize: '14px',
                fontWeight: 500,
                marginBottom: '4px'
              }}
            >
              {t('builder.colName', { defaultValue: 'Name' })}
            </label>
            <input
              type="text"
              value={workingFilterSet.name}
              onChange={e => setWorkingFilterSet({ ...workingFilterSet, name: e.target.value })}
              style={{
                width: '100%',
                padding: '8px 12px',
                border: '1px solid var(--apb-border)',
                borderRadius: 'var(--apb-radius-sm)',
                fontSize: '14px'
              }}
            />
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label
              style={{
                display: 'block',
                fontSize: '14px',
                fontWeight: 500,
                marginBottom: '4px'
              }}
            >
              {t('widget.description', { defaultValue: 'Description' })}
            </label>
            <input
              type="text"
              value={workingFilterSet.description || ''}
              onChange={e => setWorkingFilterSet({ ...workingFilterSet, description: e.target.value })}
              style={{
                width: '100%',
                padding: '8px 12px',
                border: '1px solid var(--apb-border)',
                borderRadius: 'var(--apb-radius-sm)',
                fontSize: '14px'
              }}
            />
          </div>
        </div>

        {/* Current filters section - Updated with operators */}
        <FilterSetItemsTable
          t={t}
          workingFilterSet={workingFilterSet}
          updateFilterOperator={updateFilterOperator}
          formatFilterValue={formatFilterValue}
          moveFilter={moveFilter}
          removeFilter={removeFilter}
        />

        <AvailableFilterPicker
          availableFilters={availableFilters}
          t={t}
          workingFilterSet={workingFilterSet}
          newFilterOperator={newFilterOperator}
          setNewFilterOperator={setNewFilterOperator}
          getFilterSymbol={getFilterSymbol}
          addActiveFilter={addActiveFilter}
        />

        {/* Add new filter section - with operator selector */}
        <NewFilterFields
          t={t}
          workingFilterSet={workingFilterSet}
          newFilterOperator={newFilterOperator}
          setNewFilterOperator={setNewFilterOperator}
          newFilterColumn={newFilterColumn}
          setNewFilterColumn={setNewFilterColumn}
          setNewFilterType={setNewFilterType}
          setNewFilterValue={setNewFilterValue}
          columns={columns}
          newFilterType={newFilterType}
          columnDataTypes={columnDataTypes}
          newFilterValue={newFilterValue}
          newFilterValueTo={newFilterValueTo}
          setNewFilterValueTo={setNewFilterValueTo}
          addFilter={addFilter}
        />

        {/* Footer with save/cancel buttons */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: 'auto' }}>
          <button
            onClick={onCancel}
            style={{
              padding: '8px 16px',
              backgroundColor: 'var(--apb-surface-alt)',
              color: 'var(--apb-text)',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: 'pointer',
              fontSize: '14px'
            }}
          >
            {t('widget.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button
            onClick={handleSave}
            disabled={workingFilterSet.filters.length === 0 || !workingFilterSet.name}
            style={{
              padding: '8px 16px',
              backgroundColor: workingFilterSet.filters.length > 0 && workingFilterSet.name ? 'var(--cs-accent)' : 'var(--apb-surface-alt)',
              color: workingFilterSet.filters.length > 0 && workingFilterSet.name ? 'var(--cs-on-accent, #fff)' : 'var(--apb-muted)',
              border: 'none',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: workingFilterSet.filters.length > 0 && workingFilterSet.name ? 'pointer' : 'not-allowed',
              fontSize: '14px',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            <Save size={16} style={{ marginRight: '8px' }} />
            {t('widget.save', { defaultValue: 'Save' })}
          </button>
        </div>
      </div>
    </div>
  );
};
