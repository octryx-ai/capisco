import type { ActionSettings } from '../hooks/useComponentConfig';
import type { TableLayoutState } from '../hooks/useTableLayout';
import type { useGridLocale } from '../hooks/useGridLocale';
import type { ContainerComponent } from '../../../types/component';
import React, { useState, useEffect, useCallback } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import { ColumnConfig } from '../shared/types';
import { useTableColumns } from '../hooks/useTableColumns';
import { RECURRING_COLUMNS, NO_COLUMNS } from './recurringColumnCache';

interface UseTableColumnLoadingOptions {
  gridLocale: ReturnType<typeof useGridLocale>;
  gridRef: React.MutableRefObject<AgGridReact<any>>;
  component: ContainerComponent;
  editMode: boolean;
  columns: string[];
  setColumns: React.Dispatch<React.SetStateAction<string[]>>;
  setColumnDefs: React.Dispatch<React.SetStateAction<ColDef<any, any>[]>>;
  columnDataTypes: Record<string, string>;
  inBuilder: boolean;
  currentLayout: TableLayoutState;
  getColumnConfigs: () => Record<string, ColumnConfig>;
  getActionSettings: () => ActionSettings;
  setError: React.Dispatch<React.SetStateAction<string>>;
  columnLabels: { [k: string]: string; };
}

export function useTableColumnLoading({
  gridLocale,
  gridRef,
  component,
  editMode,
  columns,
  setColumns,
  setColumnDefs,
  columnDataTypes,
  inBuilder,
  currentLayout,
  getColumnConfigs,
  getActionSettings,
  setError,
  columnLabels,
}: UseTableColumnLoadingOptions) {
  const getCurrentColumnState = useCallback(() => gridLocale.restoring.current
    ? gridLocale.savedColumns.current : gridRef.current?.api?.getColumnState?.() || [], []);

  /*
   * Columns whose loaded rows hold few recurring values: on "Auto" they get
   * the value list instead of a text field (utils/valuesFilter.ts). Judged on
   * rows the tile already has - no extra query - and kept per statement, also
   * across a remount, so the filter of a column does not change under the
   * user once it has been decided.
   */
  const recurringKey = JSON.stringify([component.id, (component as any).dataset, component.dataSource,
    component.properties?.query, component.properties?.queryName]);
  const [recurringColumns, setRecurringColumns] = useState<ReadonlySet<string>>(
    () => RECURRING_COLUMNS.get(recurringKey) ?? NO_COLUMNS);
  useEffect(() => { setRecurringColumns(RECURRING_COLUMNS.get(recurringKey) ?? NO_COLUMNS); }, [recurringKey]);
  const {
    formatProfileSignature,
    formatValue,
    createColumnDefs,
    createFilteredColumnDefs,
    buildQueryWithVisibleColumns,
    loadColumns
  } = useTableColumns({
    component,
    editMode,
    columns,
    setColumns,
    setColumnDefs,
    columnDataTypes,
    currentLayout: inBuilder ? null : currentLayout,
    getColumnConfigs,
    getActionSettings,
    setError,
    getCurrentColumnState,
    recurringColumns,
    columnLabels
  });

  useEffect(() => {
    // Shared presentation updates do not change row values. Repaint with the
    // live formatter without touching row data, filters, paging or queries.
    gridRef.current?.api?.refreshCells?.({ force: true, suppressFlash: true });
  }, [formatProfileSignature]);

  return {
    buildQueryWithVisibleColumns,
    setRecurringColumns,
    recurringKey,
    loadColumns,
    createColumnDefs,
    formatValue,
  };
}
