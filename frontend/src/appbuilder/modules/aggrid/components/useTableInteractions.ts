import { useTableGridTheme } from './useTableGridTheme';
import { useTableGridEvents } from './useTableGridEvents';
import { useTableFilterActions } from './useTableFilterActions';
import { useTableCsvExport } from './useTableCsvExport';
import { useTableSystemFilterMenu } from './useTableSystemFilterMenu';
import { useTableColumnPreferences } from './useTableColumnPreferences';
import { useTableRowSelection } from './useTableRowSelection';
import { useTableWorkflowActions } from './useTableWorkflowActions';
import { useRef } from 'react';
import { SavedFilterSet } from '../shared/types';
import type { TableState } from './useTableState';
import type { ComponentRenderProps } from '../../registry';

/** The table's interaction side: grid events, filter actions, export, sizing, column preferences, selection and actions. */
export function useTableInteractions({ component, editMode, containerId }: ComponentRenderProps, state: TableState) {
  const {
    t,
    i18n,
    resolvedPageId,
    rowData,
    columnDefs,
    loading,
    loadingRef,
    presentation,
    gridRef,
    gridLocale,
    loadState,
    setVisibleRows,
    setBrowserFilterActive,
    tableSettings,
    activeFilters,
    setEditingFilterSet,
    columnDataTypes,
    getColumnConfigs,
    getStandardFilters,
    setRuntimeFilterValues,
    setActiveFilters,
    saveTableSetting,
    loadFilterSets,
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
    systemFilterTabs,
    activeTabId,
    setActiveTabId,
    setHasUnsavedChanges,
    setShowColumnSettingsDialog,
    setColumnSearchTerm,
    columnViewName,
    setColumnViewName,
    setColumnFilterMode,
    setColumnDialogVersion,
    dialogOrder,
    setDialogOrder,
    dialogVisibility,
    setDialogVisibility,
    tableLayoutCache,
    setTableLayoutCache,
    currentLayout,
    setCurrentLayout,
    formatValue,
    serverState,
    serverMode,
    serverTotal,
    setServerFilterModel,
    setServerSort,
    loadData,
    layoutRestore,
    markLayoutDirty,
    getCurrentTableSettings,
    safeColumnSettings
  } = state;
  const gridWrapperRef = useRef<HTMLDivElement | null>(null);

  const { onGridReady, onFilterChanged, onSortChanged } = useTableGridEvents({
    setVisibleRows,
    setBrowserFilterActive,
    gridRef,
    rowData,
    gridWrapperRef,
    gridLocale,
    loadState,
    loading,
    loadingRef,
    loadData,
    component,
    serverMode,
    setServerFilterModel,
    getColumnConfigs,
    columnDataTypes,
    getStandardFilters,
    presentation,
    setActiveFilters,
    layoutRestore,
    currentLayout,
    markLayoutDirty,
    setServerSort
  });

  const { handleRemoveFilter, handleEditFilter, handleClearAllFilters } = useTableFilterActions({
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
  });

  const gridTheme = useTableGridTheme(component);

  const { exportToCsv } = useTableCsvExport({
    gridRef,
    serverState,
    serverTotal,
    rowData,
    loadState,
    t,
    component,
    getColumnConfigs,
    columnDefs,
    formatValue,
    presentation
  });

  const maxHeight = component.properties?.maxHeight ? parseInt(component.properties.maxHeight) : 500;
  const adaptiveHeight = Math.min(
    maxHeight,
    Math.max(
      160,
      Math.min(rowData.length || 1, Number(component.properties?.pageSize) || 10) * (Number(component.properties?.rowHeight) || 40) +
        (Number(component.properties?.headerHeight) || 40) +
        (component.properties?.pagination === 'false' ? 20 : 64)
    )
  );
  let pageSizes: number[] | undefined;
  if (component.properties?.paginationPageSizes) {
    try {
      const configured = JSON.parse(component.properties.paginationPageSizes);
      if (Array.isArray(configured)) {
        pageSizes = [
          ...new Set([...configured, Number(component.properties?.pageSize) || 10].map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 500))
        ].sort((a, b) => a - b);
      }
    } catch {
      /* Preserve legacy selector for invalid config. */
    }
  }

  const { openColumnMenuFor, menuAnchorRef } = useTableSystemFilterMenu({
    effectiveFilterConfigs,
    columnDataTypes,
    getStandardFilters,
    getColumnConfigs,
    setEditingSystemFilter,
    setActiveFilters,
    i18n,
    t
  });

  const { handleColumnSettings, commitDialogState, handleSaveDialogSettings } = useTableColumnPreferences({
    dialogOrder,
    dialogVisibility,
    getCurrentTableSettings,
    safeColumnSettings,
    setTableLayoutCache,
    activeTabId,
    setCurrentLayout,
    gridRef,
    setDialogOrder,
    setDialogVisibility,
    setHasUnsavedChanges,
    setColumnDialogVersion,
    systemFilterTabs,
    columnViewName,
    t,
    resolvedPageId,
    component,
    activeFilters,
    loadFilterSets,
    loadTableSettings,
    saveTableSetting,
    setActiveTabId,
    setShowColumnSettingsDialog,
    tableLayoutCache,
    tableSettings,
    columnDefs,
    getColumnConfigs,
    setColumnSearchTerm,
    setColumnViewName,
    setColumnFilterMode
  });

  // Handler for editing filter set filters
  const handleEditFilters = (filterSet: SavedFilterSet) => {
    setEditingFilterSet(filterSet);
    setShowFilterManager(false); // Close the manager while editing
  };

  const {
    selectedRows,
    selectedRowData,
    flowGridHeight,
    viewportGridHeight,
    gridColumnDefs,
    keepPageSelection,
    restoreSelectionParam,
    onRowClicked,
    onCellClickedSelect,
    onRowSelected
  } = useTableRowSelection({
    component,
    editMode,
    t,
    columnDefs,
    gridLocale,
    gridRef,
    rowData,
    activeFilters,
    gridWrapperRef,
    maxHeight
  });

  const { getActionButtons, handleActionClick, pendingApprovals, responseDialog, setResponseDialog, workflowResult, setWorkflowResult } =
    useTableWorkflowActions({
      component,
      t,
      resolvedPageId
    });

  const compactFilters = !editMode && component.properties?.compactFilters === 'true';
  const FilterPanel = compactFilters ? ('details' as const) : ('div' as const);
  return {
    gridWrapperRef,
    onGridReady,
    onFilterChanged,
    onSortChanged,
    handleRemoveFilter,
    handleEditFilter,
    handleClearAllFilters,
    gridTheme,
    exportToCsv,
    maxHeight,
    adaptiveHeight,
    pageSizes,
    openColumnMenuFor,
    menuAnchorRef,
    handleColumnSettings,
    commitDialogState,
    handleSaveDialogSettings,
    handleEditFilters,
    selectedRows,
    selectedRowData,
    flowGridHeight,
    viewportGridHeight,
    gridColumnDefs,
    keepPageSelection,
    restoreSelectionParam,
    onRowClicked,
    onCellClickedSelect,
    onRowSelected,
    getActionButtons,
    handleActionClick,
    pendingApprovals,
    responseDialog,
    setResponseDialog,
    workflowResult,
    setWorkflowResult,
    compactFilters,
    FilterPanel
  };
}
