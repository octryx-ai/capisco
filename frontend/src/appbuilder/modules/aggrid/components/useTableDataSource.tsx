import type { CountMode } from '../utils/serverMode';
import type { RequiredFilterStatus } from '../hooks/useTableFilters';
import type { ContainerComponent } from '../../../types/component';
import React, { useEffect, useCallback, useRef, useMemo } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { useTableData } from '../hooks/useTableData';
import { recurringColumns as findRecurringColumns } from '../utils/valuesFilter';
import type { ValuesFilterContext } from './ValuesFilter';
import type { ServerState } from '../hooks/useTableData';
import type { SortStep } from '../utils/filterModel';
import { RECURRING_COLUMNS } from './recurringColumnCache';

interface UseTableDataSourceOptions {
  component: ContainerComponent;
  setColumns: React.Dispatch<React.SetStateAction<string[]>>;
  editMode: boolean;
  applyFiltersToQuery: (originalQuery: string) => string;
  buildQueryWithVisibleColumns: (baseQuery: string) => string;
  requiredFiltersSatisfied: () => RequiredFilterStatus;
  setRowData: React.Dispatch<React.SetStateAction<any[]>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  loadingRef: React.MutableRefObject<boolean>;
  setColumnDataTypes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setLoadState: React.Dispatch<React.SetStateAction<{ truncated: boolean; limit: number | null; }>>;
  setOverLimit: React.Dispatch<React.SetStateAction<boolean>>;
  limitOverride: number;
  serverMode: boolean;
  serverPage: number;
  serverPageSize: number;
  serverSort: SortStep[];
  serverFilterModel: Record<string, any>;
  columnType: (field: string) => string;
  setServerTotal: React.Dispatch<React.SetStateAction<number>>;
  setServerPage: React.Dispatch<React.SetStateAction<number>>;
  setServerState: React.Dispatch<React.SetStateAction<ServerState>>;
  lastBaseQueryRef: React.MutableRefObject<string>;
  countBudget: number;
  slowCountRef: React.MutableRefObject<string>;
  countMode: CountMode;
  countLimit: number;
  rowData: any[];
  serverState: ServerState;
  columns: string[];
  gridRef: React.MutableRefObject<AgGridReact<any>>;
  setRecurringColumns: React.Dispatch<React.SetStateAction<ReadonlySet<string>>>;
  recurringKey: string;
  loadState: { truncated: boolean; limit: number | null; };
}

export function useTableDataSource({
  component,
  setColumns,
  editMode,
  applyFiltersToQuery,
  buildQueryWithVisibleColumns,
  requiredFiltersSatisfied,
  setRowData,
  setError,
  setLoading,
  loadingRef,
  setColumnDataTypes,
  setLoadState,
  setOverLimit,
  limitOverride,
  serverMode,
  serverPage,
  serverPageSize,
  serverSort,
  serverFilterModel,
  columnType,
  setServerTotal,
  setServerPage,
  setServerState,
  lastBaseQueryRef,
  countBudget,
  slowCountRef,
  countMode,
  countLimit,
  rowData,
  serverState,
  columns,
  gridRef,
  setRecurringColumns,
  recurringKey,
  loadState,
}: UseTableDataSourceOptions) {

  // Use the executed query's schema, not the sparse per-column formatting
  // configuration or the whole underlying dataset. Keep exact field/alias
  // spelling and apply the page's preferred order only to existing fields.
  const onColumnsLoaded = useCallback((names: string[]) => {
    if (!names.length) return;
    let ordered = [...new Set(names)];
    try {
      const raw = component.properties?.columnOrder;
      const preferred = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (Array.isArray(preferred)) {
        ordered = [...new Set([...preferred.filter((name: string) => ordered.includes(name)), ...ordered])];
      }
    } catch { /* invalid saved order leaves result order intact */ }
    setColumns(previous => previous.length === ordered.length && previous.every((name, i) => name === ordered[i]) ? previous : ordered);
  }, [component.properties?.columnOrder]);

  const { loadData, loadDistinctValues } = useTableData({
    component,
    editMode,
    applyFiltersToQuery,
    buildQueryWithVisibleColumns,
    requiredFiltersSatisfied,
    setRowData,
    setError,
    setLoading,
    loadingRef,
    setColumnDataTypes,
    onColumnsLoaded,
    setLoadState,
    setOverLimit,
    limitOverride,
    serverPagination: {
      enabled: serverMode,
      page: serverPage,
      pageSize: serverPageSize,
      sort: serverSort,
      filterModel: serverFilterModel,
      columnType,
      setTotal: setServerTotal,
      setPage: setServerPage,
      setServerState: setServerState,
      lastBaseQueryRef: lastBaseQueryRef,
      countBudgetMs: countBudget,
      slowCountRef: slowCountRef,
      countMode,
      countCap: countLimit
    }
  });

  /*
   * The probe for the value-list filter. Only rows that are the whole result count: in the browser, or a
   * server page that is the only one.
   */
  useEffect(() => {
    if (!Array.isArray(rowData) || rowData.length < 2) return;
    if (serverState.active && (serverState.hasNextPage || serverPage !== 0)) return;
    const found = findRecurringColumns(rowData, columns.length ? columns : Object.keys(rowData[0] || {}));
    if (found.size === 0) return;
    const active = gridRef.current?.api?.getFilterModel?.() || {};
    setRecurringColumns(previous => {
      const next = new Set(previous);
      found.forEach(field => { if (!active[field]) next.add(field); });
      if (next.size === previous.size) return previous;
      RECURRING_COLUMNS.set(recurringKey, next);
      return next;
    });
  }, [rowData, serverState.active, serverState.hasNextPage, serverPage, columns, recurringKey]);

  /*
   * What the value-list filters ask the tile (through AG Grid's context):
   * does the grid hold the whole result, and if not, the server's values.
   * Stable object, live answers - a new context would rebuild the grid.
   */
  const holdsAllRef = useRef(true);
  holdsAllRef.current = !serverState.active && !loadState.truncated;
  const distinctRef = useRef(loadDistinctValues);
  distinctRef.current = loadDistinctValues;
  const columnTypeRef = useRef(columnType);
  columnTypeRef.current = columnType;
  const gridContext = useMemo<ValuesFilterContext>(() => ({
    valuesHoldAll: () => holdsAllRef.current,
    loadDistinctValues: (field, otherModel) => distinctRef.current(field, otherModel, columnTypeRef.current)
  }), []);

  // Reactive named page queries currently expose rows without metadata. They must also replace provisional,
  // possibly sparse configured names.
  useEffect(() => {
    if (component.properties?.queryName && Array.isArray(rowData) && rowData.length > 0) {
      onColumnsLoaded(Object.keys(rowData[0]));
    }
  }, [component.properties?.queryName, rowData, onColumnsLoaded]);

  return {
    loadData,
    gridContext,
  };
}
