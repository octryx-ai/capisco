import type { i18n } from 'i18next';
import type { TFunction } from 'i18next';
import React, { useCallback, useRef } from 'react';
import { ColumnConfig, FilterTag } from '../shared/types';
import { getColumnType, resolveColumnDisplayName } from '../shared/gridColumnDefinitions';

interface UseTableSystemFilterMenuOptions {
  effectiveFilterConfigs: { [k: string]: ColumnConfig & Record<string, any>; };
  columnDataTypes: Record<string, string>;
  getStandardFilters: () => any[];
  getColumnConfigs: () => Record<string, ColumnConfig>;
  setEditingSystemFilter: React.Dispatch<React.SetStateAction<FilterTag>>;
  setActiveFilters: React.Dispatch<React.SetStateAction<FilterTag[]>>;
  i18n: i18n;
  t: TFunction<"translation", undefined>;
}

export function useTableSystemFilterMenu({
  effectiveFilterConfigs,
  columnDataTypes,
  getStandardFilters,
  getColumnConfigs,
  setEditingSystemFilter,
  setActiveFilters,
  i18n,
  t,
}: UseTableSystemFilterMenuOptions) {
  
  // Hidden anchor to open AG Grid column menu programmatically
  const menuAnchorRef = useRef<HTMLSpanElement | null>(null);

  const openColumnMenuFor = useCallback((column: string) => {
    console.log('Creating System-Filter for column:', column);
    
    // System filters are OUR OWN configurable UI, not based on AG Grid
    const columnType = getColumnType(column, effectiveFilterConfigs, columnDataTypes);
    
    // Set default values based on the column type
    let defaultValue: FilterTag['value'] = '';
    let defaultOperator = 'contains';
    let defaultFilterType = 'contains';
    
    switch (columnType) {
      case 'timestamp':
      case 'date':
      case 'datetime':
        // For date/timestamp columns: default range "today - tomorrow"
        const today = new Date();
        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);
        defaultValue = {
          from: today.toISOString().slice(0, 19),
          to: tomorrow.toISOString().slice(0, 19)
        };
        defaultOperator = 'between';
        defaultFilterType = 'inRange';
        break;
      
      case 'string':
        // For string columns: empty text field
        defaultValue = '';
        defaultOperator = 'contains';
        defaultFilterType = 'contains';
        break;
      
      case 'boolean':
        defaultValue = true;
        defaultOperator = 'equals';
        defaultFilterType = 'equals';
        break;

      case 'number':
        // For numeric columns: equals
        defaultValue = '';
        defaultOperator = 'equals';
        defaultFilterType = 'equals';
        break;
      
      default:
        // Default: contains
        defaultValue = '';
        defaultOperator = 'contains'; 
        defaultFilterType = 'contains';
    }
    
    // Reference/tenant choices are exact values, not substring searches.
    const filterColumn = effectiveFilterConfigs[column];
    if (filterColumn?.mappingListId || filterColumn?.useCustomRenderer === 'tenant') {
      defaultOperator = 'equals';
      defaultFilterType = 'equals';
    }
    const newFilter: FilterTag = {
      column: column,
      columnDisplayName: resolveColumnDisplayName(column, getStandardFilters(), getColumnConfigs()),
      operator: defaultOperator,
      value: defaultValue,
      type: columnType,
      filterType: defaultFilterType,
      label: createSystemFilterLabel(column, defaultOperator, defaultValue),
      active: true,
      source: 'system'
    };
    
    // Open SystemFilterDialog for user configuration
    setEditingSystemFilter(newFilter);
    
    console.log('✅ Opening System-Filter Dialog for column:', column);
  }, [setActiveFilters, getColumnConfigs, getStandardFilters, effectiveFilterConfigs, columnDataTypes]);

  // Helper function to create system filter labels
  const createSystemFilterLabel = (column: string, operator: string, value: any): string => {
    const display = resolveColumnDisplayName(column, getStandardFilters(), getColumnConfigs());
    if (operator === 'between' && typeof value === 'object' && value.from && value.to) {
      const fromDate = new Date(value.from).toLocaleDateString(i18n?.resolvedLanguage || i18n?.language);
      const toDate = new Date(value.to).toLocaleDateString(i18n?.resolvedLanguage || i18n?.language);
      return `${display}: ${fromDate} - ${toDate}`;
    } else if (value) {
      const opSymbol = operator === 'contains' ? '∋' :
                      operator === 'equals' ? '=' :
                      operator === 'greater_than' ? '>' :
                      operator === 'less_than' ? '<' : operator;
      return `${display} ${opSymbol} "${value}"`;
    } else {
      return `${display} ${t('widget.emptyParen', { defaultValue: '(empty)' })}`;
    }
  };

  return {
    openColumnMenuFor,
    menuAnchorRef,
  };
}
