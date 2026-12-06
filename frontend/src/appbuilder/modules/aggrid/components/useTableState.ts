import type { ComponentRenderProps } from '../../registry';
import { useTableFilterSources } from './useTableFilterSources';
import { useTableColumnLoading } from './useTableColumnLoading';
import { useTableServerPaging } from './useTableServerPaging';
import { useTableDataSource } from './useTableDataSource';
import { useTableSavedViews } from './useTableSavedViews';
import { useTableReload } from './useTableReload';
import { useTableLimits } from './useTableLimits';
import { usePagePresentation } from '../../../utils/usePagePresentation';
import { useState, useEffect, useCallback, useRef, useMemo, useContext } from 'react';
import { TileChromeContext } from '../../../components/tiles/tileEvents';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import { SavedFilterSet } from '../shared/types';
import { getColumnType } from '../shared/gridColumnDefinitions';
import { useTableLayout } from '../hooks/useTableLayout';
import { useGridLocale } from '../hooks/useGridLocale';
import { FilterTab } from '../../../types/UserSettings';
import { useTranslation } from 'react-i18next';
import { needsTenants, useTenants } from '../../../utils/tenants';
import i18next from 'i18next';
import { usePageQuery } from '../../../hooks/usePageData';
import { columnsOf } from '../../vizkit/columns';

/** The table's data side: rows and columns, filters and saved views, layout, loading and limits. */
export function useTableState({ component, editMode, pageId, containerId }: ComponentRenderProps) {
  const { t, i18n } = useTranslation();
  // in the builder (view or edit) the grid shows the configured columns, never the builder user's own saved view
  const { inBuilder } = useContext(TileChromeContext);
  // Page id for the user settings (per-grid column layout and filters): prop -> component property ->
  // currently rendered page (viewer/builder). IMPORTANT: no hard-coded fallback id.
  const resolvedPageId = pageId || parseInt(component.properties?.pageId) || (window as any).appBuilderPageId || undefined;

  // If the tile title names a tenant (${tenant.clientid}), the tile has to
  // repaint once the tenant register has arrived - otherwise the bare id
  // would stay on screen.
  useTenants(needsTenants(component.content));

  // State variables
  const [rowData, setRowData] = useState<any[]>([]);
  const [columnDefs, setColumnDefs] = useState<ColDef[]>([]);
  const pageQuery = usePageQuery(component.properties?.queryName);
  // a chart page query names its answer columns (metric and field labels) - the headers of untitled columns
  const columnLabels = useMemo(
    () =>
      Object.fromEntries(
        columnsOf(pageQuery)
          .filter(c => c.label)
          .map(c => [c.name, String(c.label)])
      ),
    [(pageQuery as any)?.chart]
  );
  const [ownLoading, setLoading] = useState<boolean>(false);
  const loading = component.properties?.queryName ? pageQuery.loading : ownLoading;
  const loadingRef = useRef<boolean>(false);
  const [ownError, setError] = useState<string | null>(null);
  // A failing named query stays visible even when a later column load clears the table's own error.
  const error = ownError || (component.properties?.queryName && pageQuery.exists ? pageQuery.error : null);
  const presentation = usePagePresentation();
  const gridRef = useRef<AgGridReact>(null);
  const gridLocale = useGridLocale(i18n?.resolvedLanguage || i18n?.language || i18next.language, gridRef);

  /* Completeness of the result: the tile loads at most `limit` rows. */
  const [loadState, setLoadState] = useState<{ truncated: boolean; limit: number | null }>({
    truncated: false,
    limit: null
  });
  const [limitOverride, setLimitOverride] = useState<number | null>(null);
  // Rows AG Grid still shows after filtering in the browser. This is the only
  // way to spot the most dangerous case: filtered, nothing found, and the
  // answer would have been outside the rows that were loaded.
  const [visibleRows, setVisibleRows] = useState<number | null>(null);
  const [browserFilterActive, setBrowserFilterActive] = useState(false);
  const [filterResetRevision, setFilterResetRevision] = useState(0);
  const previousFilterResetRevision = useRef(0);
  const {
    tableSettings,
    activeFilters,
    baseUpdateSingleFilterSet,
    setEditingFilterSet,
    columns,
    setColumns,
    columnDataTypes,
    getColumnConfigs,
    getActionSettings,
    applyFiltersToQuery,
    requiredFiltersSatisfied,
    setColumnDataTypes,
    getStandardFilters,
    getDefaultSystemFilters,
    setRuntimeFilterValues,
    filterSets,
    setActiveFilters,
    saveFilterSet,
    saveTableSetting,
    loadFilterSets,
    deleteFilterSet,
    updateFilterSet,
    loadingFilterSets,
    loadTableSettings,
    baseEditFilter,
    baseRemoveFilter,
    setRuntimeFilterOps,
    editingSystemFilter,
    setEditingSystemFilter,
    baseAddUserFilter,
    baseClearAllFilters,
    effectiveFilterConfigs,
    setShowFilterManager,
    errorFilterSets,
    setShowSaveFilterDialog,
    savedFilterSets,
    baseApplySavedFilter,
    showSaveFilterDialog,
    baseSaveLocalFilterSet,
    showFilterManager,
    baseUpdateSavedFilterSets,
    editingFilterSet
  } = useTableFilterSources({
    component,
    presentation,
    gridRef,
    resolvedPageId
  });

  const [systemFilterTabs, setSystemFilterTabs] = useState<FilterTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string>('default');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showColumnSettingsDialog, setShowColumnSettingsDialog] = useState(false);
  const [columnSearchTerm, setColumnSearchTerm] = useState('');
  const [columnViewName, setColumnViewName] = useState('');
  // Column settings dialog helpers
  const [columnFilterMode, setColumnFilterMode] = useState<'all' | 'visible' | 'hidden'>('all');
  const [, setColumnDialogVersion] = useState(0); // force re-render after grid ops
  const [dialogOrder, setDialogOrder] = useState<string[] | null>(null);
  const [dialogVisibility, setDialogVisibility] = useState<Record<string, boolean>>({});

  const isDefaultTab = useCallback((tabId: string) => tabId === 'default', []);

  const { tableLayoutCache, setTableLayoutCache, currentLayout, setCurrentLayout } = useTableLayout({
    activeTabId,
    systemFilterTabs,
    tableSettings,
    columnDefs,
    activeFilters,
    isDefaultTab,
    setHasUnsavedChanges
  });

  const handleUpdateSingleFilterSet = useCallback(
    (filterSet: SavedFilterSet) => {
      baseUpdateSingleFilterSet(filterSet);
      setEditingFilterSet(null);
    },
    [baseUpdateSingleFilterSet, setEditingFilterSet]
  );

  const { buildQueryWithVisibleColumns, setRecurringColumns, recurringKey, loadColumns, createColumnDefs, formatValue } = useTableColumnLoading({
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
    columnLabels
  });

  const {
    columnComparison,
    serverState,
    setOverLimit,
    serverMode,
    serverPage,
    serverPageSize,
    serverSort,
    serverFilterModel,
    setServerTotal,
    setServerPage,
    setServerState,
    lastBaseQueryRef,
    countBudget,
    slowCountRef,
    countMode,
    countLimit,
    serverTotal,
    setServerFilterModel,
    setServerSort,
    alwaysPassFilter
  } = useTableServerPaging({ component });

  const columnSortingEnabled = component.properties?.enableSorting !== 'false';
  const columnFilteringEnabled = component.properties?.enableFilter !== 'false';
  const columnResizingEnabled = component.properties?.enableColumnResize !== 'false';
  // AG Grid reapplies stateful defaults when this object changes. A fresh
  // inline object restored flex:1 on row selection and discarded user widths.
  const defaultColumnDefinition = useMemo<ColDef>(
    () => ({
      flex: 1,
      minWidth: 100,
      sortable: columnSortingEnabled,
      filter: columnFilteringEnabled,
      resizable: columnResizingEnabled,
      comparator: columnComparison
    }),
    [columnSortingEnabled, columnFilteringEnabled, columnResizingEnabled, columnComparison]
  );

  /*
   * When the mode changes (server-side <-> in the browser), AG Grid has to
   * repeat its filter pass - otherwise the rows from the previous mode would
   * stay. The call also triggers our own onFilterChanged; that is harmless
   * because it checks there for unchanged content.
   */
  useEffect(() => {
    gridRef.current?.api?.onFilterChanged?.();
  }, [serverState.active]);

  const columnType = useCallback((field: string) => getColumnType(field, getColumnConfigs(), columnDataTypes), [getColumnConfigs, columnDataTypes]);

  // Measurable in the browser: the first frame painted after the rows were
  // handed over (grid:<id>:painted), against grid:<id>:data from the load.
  const paintMarkedRef = useRef(false);
  useEffect(() => {
    if (paintMarkedRef.current || !Array.isArray(rowData) || rowData.length === 0) return;
    paintMarkedRef.current = true;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        try {
          performance.mark(`grid:${component.id}:painted`);
        } catch {
          /* no Performance API */
        }
      })
    );
  }, [rowData, component.id]);
  const { loadData, gridContext } = useTableDataSource({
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
    loadState
  });

  // Track previous values to prevent unnecessary reloads

  const {
    layoutRestore,
    markLayoutDirty,
    getCurrentTableSettings,
    safeColumnSettings,
    chooserIds,
    handleTabChange,
    handleCreateTab,
    handleRenameTab,
    handleDeleteTab,
    handleSaveCurrentFilters
  } = useTableSavedViews({
    activeTabId,
    getStandardFilters,
    getDefaultSystemFilters,
    getColumnConfigs,
    t,
    filterSets,
    setSystemFilterTabs,
    columnDefs,
    currentLayout,
    editMode,
    inBuilder,
    setActiveTabId,
    systemFilterTabs,
    activeFilters,
    setRowData,
    setError,
    gridRef,
    setActiveFilters,
    setHasUnsavedChanges,
    tableLayoutCache,
    setCurrentLayout,
    gridLocale,
    saveFilterSet,
    saveTableSetting,
    setTableLayoutCache,
    loadFilterSets,
    deleteFilterSet,
    updateFilterSet,
    loadingFilterSets,
    loadTableSettings
  });

  // Layout restoration is applied to the actual grid by useColumnLayoutRestore.

  useTableReload({
    component,
    activeTabId,
    getStandardFilters,
    getDefaultSystemFilters,
    getColumnConfigs,
    setActiveFilters,
    activeFilters,
    previousFilterResetRevision,
    filterResetRevision,
    requiredFiltersSatisfied,
    loadingRef,
    loadData,
    loading,
    serverMode,
    serverPage,
    serverSort,
    serverFilterModel,
    systemFilterTabs,
    isDefaultTab,
    setHasUnsavedChanges,
    editMode,
    loadColumns,
    setColumnDefs,
    createColumnDefs,
    setColumns,
    setRowData,
    pageQuery,
    setLoadState,
    setColumnDataTypes,
    columnDefs,
    setError
  });

  const { serverCount, nextLoadStep, loadMore, serverPossible, showAll } = useTableLimits({
    loadState,
    serverState,
    rowData,
    serverTotal,
    serverPage,
    serverPageSize,
    setLimitOverride,
    serverMode,
    component,
    loadingRef,
    loadData,
    setOverLimit,
    slowCountRef,
    limitOverride
  });
  return {
    t,
    i18n,
    resolvedPageId,
    rowData,
    columnDefs,
    pageQuery,
    loading,
    loadingRef,
    error,
    presentation,
    gridRef,
    gridLocale,
    loadState,
    visibleRows,
    setVisibleRows,
    browserFilterActive,
    setBrowserFilterActive,
    setFilterResetRevision,
    tableSettings,
    activeFilters,
    setEditingFilterSet,
    columns,
    columnDataTypes,
    getColumnConfigs,
    getStandardFilters,
    setRuntimeFilterValues,
    setActiveFilters,
    saveTableSetting,
    loadFilterSets,
    loadingFilterSets,
    loadTableSettings,
    baseEditFilter,
    baseRemoveFilter,
    setRuntimeFilterOps,
    editingSystemFilter,
    setEditingSystemFilter,
    baseAddUserFilter,
    baseClearAllFilters,
    effectiveFilterConfigs,
    setShowFilterManager,
    errorFilterSets,
    setShowSaveFilterDialog,
    savedFilterSets,
    baseApplySavedFilter,
    showSaveFilterDialog,
    baseSaveLocalFilterSet,
    showFilterManager,
    baseUpdateSavedFilterSets,
    editingFilterSet,
    systemFilterTabs,
    activeTabId,
    setActiveTabId,
    hasUnsavedChanges,
    setHasUnsavedChanges,
    showColumnSettingsDialog,
    setShowColumnSettingsDialog,
    columnSearchTerm,
    setColumnSearchTerm,
    columnViewName,
    setColumnViewName,
    columnFilterMode,
    setColumnFilterMode,
    setColumnDialogVersion,
    dialogOrder,
    setDialogOrder,
    dialogVisibility,
    setDialogVisibility,
    isDefaultTab,
    tableLayoutCache,
    setTableLayoutCache,
    currentLayout,
    setCurrentLayout,
    handleUpdateSingleFilterSet,
    formatValue,
    serverState,
    serverMode,
    serverPage,
    serverPageSize,
    setServerPage,
    serverTotal,
    setServerFilterModel,
    setServerSort,
    alwaysPassFilter,
    defaultColumnDefinition,
    loadData,
    gridContext,
    layoutRestore,
    markLayoutDirty,
    getCurrentTableSettings,
    safeColumnSettings,
    chooserIds,
    handleTabChange,
    handleCreateTab,
    handleRenameTab,
    handleDeleteTab,
    handleSaveCurrentFilters,
    serverCount,
    nextLoadStep,
    loadMore,
    serverPossible,
    showAll
  };
}

export type TableState = ReturnType<typeof useTableState>;
