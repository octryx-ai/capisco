import type { usePagePresentation } from '../../../utils/usePagePresentation';
import type { ContainerComponent } from '../../../types/component';
import React, { useState, useCallback, useMemo } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { useComponentConfig } from '../hooks/useComponentConfig';
import { useTableFilters } from '../hooks/useTableFilters';
import { useUserSettings } from '../../../hooks/useUserSettings';
import { filterColumnConfigs } from '../utils/filterPresentation';

interface UseTableFilterSourcesOptions {
  component: ContainerComponent;
  presentation: ReturnType<typeof usePagePresentation>;
  gridRef: React.MutableRefObject<AgGridReact<any>>;
  resolvedPageId: any;
}

export function useTableFilterSources({
  component,
  presentation,
  gridRef,
  resolvedPageId,
}: UseTableFilterSourcesOptions) {
  const [columnDataTypes, setColumnDataTypes] = useState<Record<string, string>>({});
  
  // Add state to track available columns (derived from columnDefs)
  const [columns, setColumns] = useState<string[]>([]);

  const getValidColumns = useCallback(() => columns, [columns]);

  const { getColumnConfigs, getActionSettings } = useComponentConfig(component);
  const effectiveFilterConfigs = useMemo(
    () => filterColumnConfigs(getColumnConfigs(), presentation.formatProfiles || {}),
    [getColumnConfigs, presentation.formatProfiles]
  );

  const {
    activeFilters,
    setActiveFilters,
    runtimeFilterValues,
    setRuntimeFilterValues,
    runtimeFilterOps,
    setRuntimeFilterOps,
    savedFilterSets,
    showSaveFilterDialog,
    setShowSaveFilterDialog,
    showFilterManager,
    setShowFilterManager,
    editingSystemFilter,
    setEditingSystemFilter,
    editingFilterSet,
    setEditingFilterSet,
    getStandardFilters,
    getEffectiveFilters,
    getDefaultSystemFilters,
    requiredFiltersSatisfied,
    applyFiltersToQuery,
    addUserFilter: baseAddUserFilter,
    editFilter: baseEditFilter,
    removeFilter: baseRemoveFilter,
    clearAllFilters: baseClearAllFilters,
    saveLocalFilterSet: baseSaveLocalFilterSet,
    applySavedFilter: baseApplySavedFilter,
    updateSavedFilterSets: baseUpdateSavedFilterSets,
    updateSingleFilterSet: baseUpdateSingleFilterSet,
    quoteValue,
    buildWhereFromFilters
  } = useTableFilters({
    component,
    gridRef,
    getColumnConfigs,
    columnDataTypes,
    getValidColumns
  });

  // Tab System State
  const componentId = component.id;
  const {
    filterSets,
    loadingFilterSets,
    errorFilterSets,
    loadFilterSets,
    saveFilterSet,
    updateFilterSet,
    deleteFilterSet,
    // table settings
    tableSettings,
    loadTableSettings,
    saveTableSetting
  } = useUserSettings(resolvedPageId, componentId);

  return {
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
    runtimeFilterValues,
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
    runtimeFilterOps,
    setShowSaveFilterDialog,
    savedFilterSets,
    baseApplySavedFilter,
    showSaveFilterDialog,
    baseSaveLocalFilterSet,
    showFilterManager,
    baseUpdateSavedFilterSets,
    editingFilterSet,
  };
}
