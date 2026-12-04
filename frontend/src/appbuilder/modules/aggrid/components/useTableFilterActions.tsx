import React, { useCallback } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import { FilterTag } from '../shared/types';

interface UseTableFilterActionsOptions {
  activeFilters: FilterTag[];
  baseEditFilter: (column: string) => void;
  gridRef: React.MutableRefObject<AgGridReact<any>>;
  columnDefs: ColDef<any, any>[];
  baseRemoveFilter: (column: string) => void;
  setRuntimeFilterValues: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  setRuntimeFilterOps: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  editingSystemFilter: FilterTag;
  setEditingSystemFilter: React.Dispatch<React.SetStateAction<FilterTag>>;
  baseAddUserFilter: (def: { column: string; type: string; operator: string; value?: any; valueTo?: any }) => void;
  baseClearAllFilters: () => void;
}

export function useTableFilterActions({
  activeFilters,
  baseEditFilter,
  gridRef,
  columnDefs,
  baseRemoveFilter,
  setRuntimeFilterValues,
  setRuntimeFilterOps,
  editingSystemFilter,
  setEditingSystemFilter,
  baseAddUserFilter,
  baseClearAllFilters
}: UseTableFilterActionsOptions) {
  // Editing filters - distinguishes between system and client filters
  const handleEditFilter = useCallback(
    (column: string) => {
      console.log('editFilter called for column:', column);

      // Check whether this is a system filter
      const systemFilter = activeFilters.find(f => f.column === column && f.source === 'system');

      if (systemFilter) {
        console.log('📝 Opening System-Filter Dialog for column:', column);
        baseEditFilter(column);
        return;
      }

      // For client filters (AG Grid): AG Grid's own edit functionality
      const api = gridRef.current?.api;
      if (!api) {
        console.warn('Grid API not available');
        return;
      }

      console.log('🔵 Editing Client-Filter (AG Grid) for column:', column);

      // Only try the various approaches for AG Grid client filters
      const columnExists = columnDefs.some(colDef => colDef.field === column);
      if (!columnExists) {
        console.warn(`Column ${column} not found in grid for client filter editing`);
        return;
      }

      // Method 1: Header menu button
      const headerElement = document.querySelector(`[col-id="${column}"] .ag-header-cell-menu-button`);
      if (headerElement) {
        console.log('Found header menu button, clicking it');
        (headerElement as HTMLElement).click();
        return;
      }

      // Method 2: Floating filter input
      const floatingFilterElement = document.querySelector(`[col-id="${column}"] .ag-floating-filter-input input`);
      if (floatingFilterElement) {
        console.log('Found floating filter input, focusing it');
        (floatingFilterElement as HTMLElement).focus();
        return;
      }

      console.log('Could not open AG Grid filter editor for column:', column);
    },
    [activeFilters, columnDefs, baseEditFilter]
  );

  const handleRemoveFilter = useCallback(
    (column: string) => {
      baseRemoveFilter(column);

      setRuntimeFilterValues(prev => {
        const updated = { ...prev };
        delete updated[column];
        return updated;
      });

      setRuntimeFilterOps(prev => {
        const updated = { ...prev };
        delete updated[column];
        return updated;
      });

      if (editingSystemFilter && editingSystemFilter.column === column) {
        setEditingSystemFilter(null);
      }
    },
    [baseRemoveFilter, setRuntimeFilterValues, setRuntimeFilterOps, editingSystemFilter]
  );

  const handleClearAllFilters = useCallback(() => {
    baseClearAllFilters();
    setRuntimeFilterValues({});
    setRuntimeFilterOps({});
    console.log('🗑️ Cleared all system filters (client filters remain)');
  }, [baseClearAllFilters, setRuntimeFilterValues, setRuntimeFilterOps]);

  return {
    handleRemoveFilter,
    handleEditFilter,
    handleClearAllFilters
  };
}
