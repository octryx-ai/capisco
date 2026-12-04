import type { TableLayoutState } from '../hooks/useTableLayout';
import type { usePagePresentation } from '../../../utils/usePagePresentation';
import type { useGridLocale } from '../hooks/useGridLocale';
import type { ContainerComponent } from '../../../types/component';
import React, { useEffect, useCallback } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { GridReadyEvent, FilterChangedEvent, GridApi } from 'ag-grid-community';
import { ColumnConfig, FilterTag } from '../shared/types';
import { getColumnType, resolveColumnDisplayName } from '../shared/gridColumnDefinitions';
import { gridFilterTags } from '../utils/gridFilterTags';
import { tenantDisplay } from '../../../utils/tenants';
import { cachedMappingItems, findMappingItem } from '../../../services/mappingListCache';
import { inheritFormat } from '../../../utils/formatProfiles';
import { resolveI18n } from '../../../utils/textResolve';
import i18next from 'i18next';
import { getAgGridLocaleText } from '../shared/agGridLocale';
import type { SortStep } from '../utils/filterModel';

interface UseTableGridEventsOptions {
  setVisibleRows: React.Dispatch<React.SetStateAction<number>>;
  setBrowserFilterActive: React.Dispatch<React.SetStateAction<boolean>>;
  gridRef: React.MutableRefObject<AgGridReact<any>>;
  rowData: any[];
  gridWrapperRef: React.MutableRefObject<HTMLDivElement>;
  gridLocale: ReturnType<typeof useGridLocale>;
  loadState: { truncated: boolean; limit: number | null };
  loading: boolean;
  loadingRef: React.MutableRefObject<boolean>;
  loadData: (options?: { reuseNamedSnapshot?: boolean }) => Promise<void>;
  component: ContainerComponent;
  serverMode: boolean;
  setServerFilterModel: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  getColumnConfigs: () => Record<string, ColumnConfig>;
  columnDataTypes: Record<string, string>;
  getStandardFilters: () => any[];
  presentation: ReturnType<typeof usePagePresentation>;
  setActiveFilters: React.Dispatch<React.SetStateAction<FilterTag[]>>;
  layoutRestore: {
    onReady: (readyApi: GridApi, preservedLocaleState?: boolean) => void;
    restoring: React.MutableRefObject<boolean>;
    hasSavedWidths: React.MutableRefObject<boolean>;
  };
  currentLayout: TableLayoutState;
  markLayoutDirty: (event?: any) => void;
  setServerSort: React.Dispatch<React.SetStateAction<SortStep[]>>;
}

export function useTableGridEvents({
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
}: UseTableGridEventsOptions) {
  /*
   * How many rows does the grid still show after filtering in the browser, and is it filtering at all? Both
   * are only available from AG Grid itself.
   */
  const updateVisibility = useCallback((api: any) => {
    if (!api || typeof api.getDisplayedRowCount !== 'function') return;
    setVisibleRows(api.getDisplayedRowCount());
    const gridFilterModel = typeof api.getFilterModel === 'function' ? api.getFilterModel() : null;
    setBrowserFilterActive(!!gridFilterModel && Object.keys(gridFilterModel).length > 0);
  }, []);
  useEffect(() => {
    updateVisibility(gridRef.current?.api);
  }, [rowData, updateVisibility]);

  /*
   * Keep the paging bar honest: "1 to 25 of 200" becomes "1 to 25 of at least 200". A language change
   * recreates only the grid with its public state restored.
   */
  useEffect(() => {
    const root = gridWrapperRef.current;
    if (!root) return;
    const word = getAgGridLocaleText(gridLocale.language, loadState.truncated)?.of ?? (loadState.truncated ? 'of at least' : 'of');
    root.querySelectorAll('[id$="-of"], [id$="-of-page"]').forEach(element => {
      if (element.textContent !== word) element.textContent = word;
    });
  }, [loadState.truncated, rowData, loading, gridLocale.language, gridLocale.readyRevision]);

  // Data change (action button/form): reload the table
  useEffect(() => {
    const handler = () => {
      if (!loadingRef.current) loadData();
    };
    document.addEventListener('appbuilder-data-changed', handler);
    return () => document.removeEventListener('appbuilder-data-changed', handler);
  }, [loadData]);

  // Global filter bar: reload data when it changes
  useEffect(() => {
    const handler = () => {
      if (!loadingRef.current) loadData();
    };
    document.addEventListener('appbuilder-filters-changed', handler);
    return () => document.removeEventListener('appbuilder-filters-changed', handler);
  }, [loadData]);

  // Detail tables: if the query uses ${field} placeholders, reload on row selection
  useEffect(() => {
    const rowSelectionReload = (event: Event) => {
      // The grid that was clicked in must NOT reload itself - otherwise it
      // would immediately lose its selection again.
      const sourceId = (event as CustomEvent)?.detail?.componentId;
      if (sourceId && sourceId === component.id) return;

      // Only real row placeholders count. ${param.x}/${filter.x}/${input.x}
      // do not depend on the row selection - otherwise a master grid with a
      // filter query would reload on every click.
      const q = component.properties?.query || '';
      const usesRowPlaceholder = Array.from(q.matchAll(/\$\{([^}]+)\}/g)).some(m => !/^(param|filter|input)\./.test(String(m[1]).trim()));
      if (usesRowPlaceholder && !loadingRef.current) {
        loadData();
      }
    };
    document.addEventListener('row-selected', rowSelectionReload);
    return () => document.removeEventListener('row-selected', rowSelectionReload);
  }, [loadData, component.properties?.query, component.id]);

  const onFilterChanged = useCallback(
    (event: FilterChangedEvent) => {
      if (gridLocale.ignoreEvent(event.api)) return;
      // AG Grid filter changes create light blue tags (client-side filters)
      // System filters (light green) are managed separately via addUserFilter
      console.log('AG Grid filter changed (client-side):', event.api.getFilterModel());

      // "client-side" is meant literally here: filtering runs over the loaded
      // rows. If the result is truncated, the notice has to say so - and for
      // that it needs the number of rows now visible.
      updateVisibility(event.api);

      const filterModel = event.api.getFilterModel();

      // Server-side, the model travels into the query path and is translated to
      // SQL there. Comparing via the string is necessary because AG Grid hands
      // out a NEW object on every event - otherwise the tile would reload
      // merely because it had taken a look.
      if (serverMode) {
        // An empty model and no model are the same set. AG Grid reports {}
        // where the tile started from null - and that difference alone, raised
        // when the mode switched to server-side, fetched the first page twice.
        const normalised = filterModel && Object.keys(filterModel).length > 0 ? filterModel : null;
        setServerFilterModel(before => (JSON.stringify(before ?? null) === JSON.stringify(normalised) ? before : (normalised as Record<string, any> | null)));
      }

      // Describe the model the grid ACTUALLY applies; never reinterpret its
      // operators or discard combined predicates when building display chips.
      const agGridFilters = gridFilterTags(filterModel, {
        columnType: column => getColumnType(column, getColumnConfigs(), columnDataTypes),
        columnLabel: column => resolveColumnDisplayName(column, getStandardFilters(), getColumnConfigs()),
        language: i18next.resolvedLanguage || i18next.language,
        inRangeInclusive: column => event.api.getColumn?.(column)?.getColDef?.()?.filterParams?.inRangeInclusive === true,
        // A ticked value reads as the cell shows it ("Rejected", not "R").
        valueLabel: (column, value) => {
          const config = inheritFormat(getColumnConfigs()[column] || { field: column }, presentation.formatProfiles || {}) as ColumnConfig;
          const item =
            findMappingItem(config.valueMappings as any, value) ??
            (config.mappingListId ? findMappingItem(cachedMappingItems(String(config.mappingListId)), value) : undefined);
          if (item) return resolveI18n(String(item.displayValue ?? value), i18next.t.bind(i18next) as any);
          if (config.useCustomRenderer === 'tenant' && value !== null && value !== '') return tenantDisplay(value);
          return undefined;
        }
      });

      // Update activeFilters: keep system filters, replace AG Grid filters
      setActiveFilters(prev => {
        const systemFilters = prev.filter(f => f.source === 'system');
        const agGridFilterColumns = new Set(agGridFilters.map(f => f.column));

        // Keep system filters that don't conflict with AG Grid filters
        const nonConflictingSystemFilters = systemFilters.filter(f => !agGridFilterColumns.has(f.column));

        return [...nonConflictingSystemFilters, ...agGridFilters];
      });
    },
    [getColumnConfigs, columnDataTypes, serverMode, updateVisibility, getStandardFilters, gridLocale.ignoreEvent, presentation.formatProfiles]
  );

  const onGridReady = useCallback(
    (params: GridReadyEvent): void => {
      window.agGridGlobal = { api: params.api };
      const restoringLocale = gridLocale.onReady(params.api, () => onFilterChanged({ api: params.api } as FilterChangedEvent));
      layoutRestore.onReady(params.api, restoringLocale);
      // Personal fixed widths and locale snapshots must not be fitted away.
      if (restoringLocale || Object.keys(currentLayout?.columnWidths || {}).length) return;
      setTimeout(() => {
        if (!params.api.isDestroyed() && !gridLocale.ignoreEvent(params.api) && !layoutRestore.hasSavedWidths.current) params.api.sizeColumnsToFit();
      }, 100);
    },
    [gridLocale.onReady, gridLocale.ignoreEvent, onFilterChanged, layoutRestore.onReady, currentLayout]
  );

  /**
   * Sorting. Server-side this means: do not re-sort the loaded page, but re-order the WHOLE set and fetch
   * the first page of that.
   */
  const onSortChanged = useCallback(
    (event: any) => {
      if (gridLocale.ignoreEvent(event?.api)) return;
      markLayoutDirty(event);
      if (!serverMode) return;
      const state = (event?.api?.getColumnState?.() ?? []) as any[];
      const steps: SortStep[] = state
        .filter(s => s?.sort === 'asc' || s?.sort === 'desc')
        .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
        .map(s => ({ column: String(s.colId), direction: s.sort as 'asc' | 'desc' }));
      setServerSort(before => (JSON.stringify(before) === JSON.stringify(steps) ? before : steps));
    },
    [markLayoutDirty, serverMode, gridLocale.ignoreEvent]
  );

  return {
    onGridReady,
    onFilterChanged,
    onSortChanged
  };
}
