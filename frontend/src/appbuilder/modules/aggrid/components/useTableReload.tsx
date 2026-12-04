import type { PageQueryHandle } from '../../../hooks/usePageData';
import type { RequiredFilterStatus } from '../hooks/useTableFilters';
import type { ContainerComponent } from '../../../types/component';
import React, { useEffect, useRef, useMemo } from 'react';
import { ColDef } from 'ag-grid-community';
import { ColumnConfig, FilterTag } from '../shared/types';
import { detectColumnDataTypes } from '../shared/gridColumnDefinitions';
import { FilterTab } from '../../../types/UserSettings';
import { defaultFilterTags } from '../utils/defaultFilterTags';
import { hasSatisfiedPageParams } from '../../../utils/textResolve';
import { useTenants } from '../../../utils/tenants';
import type { SortStep } from '../utils/filterModel';

interface UseTableReloadOptions {
  component: ContainerComponent;
  activeTabId: string;
  getStandardFilters: () => any[];
  getDefaultSystemFilters: () => any[];
  getColumnConfigs: () => Record<string, ColumnConfig>;
  setActiveFilters: React.Dispatch<React.SetStateAction<FilterTag[]>>;
  activeFilters: FilterTag[];
  previousFilterResetRevision: React.MutableRefObject<number>;
  filterResetRevision: number;
  requiredFiltersSatisfied: () => RequiredFilterStatus;
  loadingRef: React.MutableRefObject<boolean>;
  loadData: (options?: { reuseNamedSnapshot?: boolean }) => Promise<void>;
  loading: boolean;
  serverMode: boolean;
  serverPage: number;
  serverSort: SortStep[];
  serverFilterModel: Record<string, any>;
  systemFilterTabs: FilterTab[];
  isDefaultTab: (tabId: string) => tabId is 'default';
  setHasUnsavedChanges: React.Dispatch<React.SetStateAction<boolean>>;
  editMode: boolean;
  loadColumns: () => Promise<void>;
  setColumnDefs: React.Dispatch<React.SetStateAction<ColDef<any, any>[]>>;
  createColumnDefs: (columns: string[], data: any[]) => ColDef[];
  setColumns: React.Dispatch<React.SetStateAction<string[]>>;
  setRowData: React.Dispatch<React.SetStateAction<any[]>>;
  pageQuery: PageQueryHandle;
  setLoadState: React.Dispatch<React.SetStateAction<{ truncated: boolean; limit: number | null }>>;
  setColumnDataTypes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  columnDefs: ColDef<any, any>[];
  setError: React.Dispatch<React.SetStateAction<string>>;
}

export function useTableReload({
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
}: UseTableReloadOptions) {
  const prevSourceKeyRef = useRef<string | null>(null);
  const prevQueryRef = useRef<string | null>(null);
  const prevReloadTimestampRef = useRef<string | null>(null);
  const prevEditModeRef = useRef<boolean | null>(null);

  /**
   * Does this table need the tenant register? Two reasons: a column shows tenant names, or a filter
   * defaults to `tenant.own`.
   */
  const needsTenantRegistry = useMemo(() => {
    const configText = String(component.properties?.columnConfigs || '');
    const defaults = String(component.properties?.defaultSystemFilters || '');
    return configText.includes('useCustomRenderer":"tenant') || configText.includes('useCustomRenderer": "tenant') || defaults.includes('tenant.own');
  }, [component.properties?.columnConfigs, component.properties?.defaultSystemFilters]);
  // The user's own tenant comes from a fetch. Without this subscription a
  // `tenant.own` default would be empty on first paint and nothing would
  // fill it in afterwards.
  const tenantRegistryLoaded = useTenants(needsTenantRegistry);

  // Auto-apply default system filters as templates that create editable system filters
  useEffect(() => {
    if (activeTabId === 'default') {
      const editable = defaultFilterTags(getStandardFilters(), getDefaultSystemFilters(), getColumnConfigs());
      setActiveFilters(previous => [...previous.filter(f => f.source !== 'system'), ...editable]);
    }
  }, [activeTabId, getDefaultSystemFilters, getStandardFilters, getColumnConfigs, tenantRegistryLoaded]);

  // Applying a system filter IS the search: as soon as the filters change and the required filters are
  // satisfied, data is loaded. The signature only changes on apply (not while typing) - no storm of loads.
  const systemFilterSignature = JSON.stringify(activeFilters.filter(f => f.source === 'system').map(f => [f.column, f.operator, f.value, (f as any).active]));
  /** A query is already running while the filters change? Then the change must not be dropped. */
  const pendingReloadRef = useRef(false);
  useEffect(() => {
    const resetRequested = previousFilterResetRevision.current !== filterResetRevision;
    previousFilterResetRevision.current = filterResetRevision;
    if (systemFilterSignature === '[]' && !resetRequested) return;
    if (!requiredFiltersSatisfied().ok) return;
    if (loadingRef.current) {
      pendingReloadRef.current = true;
      return;
    }
    loadData();
  }, [systemFilterSignature, filterResetRevision]);
  useEffect(() => {
    if (loading || !pendingReloadRef.current) return;
    pendingReloadRef.current = false;
    if (!requiredFiltersSatisfied().ok) return;
    loadData();
  }, [loading]);

  /*
   * Server-side, column filters, sorting and the paging position are part of the QUERY, not merely a matter of
   * presentation. If any of them changes, the data has to be fetched again.
   */
  const serverSignature = serverMode
    ? JSON.stringify([serverPage, serverSort, serverFilterModel, serverSort.map(step => [step.column, getColumnConfigs()[step.column]?.sortNulls || 'grid'])])
    : '';
  const serverSignatureRef = useRef<string | null>(null);
  useEffect(() => {
    if (!serverMode) return;
    if (serverSignatureRef.current === serverSignature) return;
    const first = serverSignatureRef.current === null;
    serverSignatureRef.current = serverSignature;
    if (first) return;
    if (!requiredFiltersSatisfied().ok) return;
    // If a query is already running, the change must not be dropped - that is
    // what the reload flag above is for.
    if (loadingRef.current) {
      pendingReloadRef.current = true;
      return;
    }
    void loadData();
  }, [serverSignature, serverMode]);

  // Track unsaved changes in active filters
  useEffect(() => {
    const currentTab = systemFilterTabs.find(t => t.id === activeTabId);
    if (currentTab && !isDefaultTab(activeTabId)) {
      const currentFilters = JSON.stringify(activeFilters.filter(f => f.source === 'system').sort((a, b) => a.column.localeCompare(b.column)));
      const tabFilters = JSON.stringify(currentTab.filters.sort((a, b) => a.column.localeCompare(b.column)));
      setHasUnsavedChanges(currentFilters !== tabFilters);
    } else {
      setHasUnsavedChanges(false);
    }
  }, [activeFilters, systemFilterTabs, activeTabId, isDefaultTab]);

  const sourceInputsKey = JSON.stringify([
    component.dataSource,
    (component as any).dataset,
    component.properties?.query,
    component.properties?.queryName,
    component.properties?._reloadTimestamp,
    editMode
  ]);
  const latestSourceInputs = useRef(sourceInputsKey);
  latestSourceInputs.current = sourceInputsKey;
  useEffect(() => {
    // A source/query change during a load must be retried when it finishes.
    // Do not mark the new inputs as loaded before the loader can accept them.
    if (loadingRef.current) return;
    const stillCurrent = () => latestSourceInputs.current === sourceInputsKey;
    const currentDataSource = component.dataSource || '';
    const currentDataset = (component as any).dataset || '';
    const currentSourceKey = currentDataset ? `dataset:${currentDataset}` : currentDataSource ? `datasource:${currentDataSource}` : '';
    const currentQuery = component.properties?.query || '';
    // A named page query counts as a data source: then the grid needs neither
    // a dataset nor SQL of its own.
    const currentQueryName = component.properties?.queryName || '';
    const reloadTimestamp = component.properties?._reloadTimestamp || '';
    if (
      prevSourceKeyRef.current !== currentSourceKey ||
      prevQueryRef.current !== currentQuery + '|' + currentQueryName ||
      prevReloadTimestampRef.current !== reloadTimestamp ||
      prevEditModeRef.current !== editMode
    ) {
      const queryEdit =
        editMode && prevSourceKeyRef.current === currentSourceKey && prevQueryRef.current !== currentQuery + '|' + currentQueryName && !currentQueryName;
      const refresh = () => {
        if (!stillCurrent()) return;
        // Track combined source key (dataset or datasource)
        prevSourceKeyRef.current = currentSourceKey;
        prevQueryRef.current = currentQuery + '|' + currentQueryName;
        prevReloadTimestampRef.current = reloadTimestamp;
        prevEditModeRef.current = editMode;

        if (currentQueryName || ((currentDataset || currentDataSource) && currentQuery)) {
          (async () => {
            try {
              // Load real data in the EDITOR too (same rules as the viewer): without data the business user
              // cannot judge columns or formats. Context navigation (every ${param.x} of the query filled in,
              // e.g. via a tile link) loads even with autoLoad=false: the context IS the search.
              const defaultsPending =
                activeTabId === 'default' &&
                !activeFilters.some(f => f.source === 'system') &&
                defaultFilterTags(getStandardFilters(), getDefaultSystemFilters(), getColumnConfigs()).length > 0;
              const autoLoad = !defaultsPending && (component.properties?.autoLoad !== 'false' || hasSatisfiedPageParams(component.properties?.query));
              if (currentQueryName) {
                // For a named page query, fetch the data first: the columns are
                // derived from the first row, and the layer's definitions may
                // only become available after the first run.
                if (autoLoad && !loadingRef.current) {
                  await loadData({ reuseNamedSnapshot: !editMode && !reloadTimestamp });
                }
                if (stillCurrent()) await loadColumns();
                return;
              }
              await loadColumns();
              if (!stillCurrent()) return;
              // In display mode (viewer/preview) load data automatically unless
              // explicitly disabled (properties.autoLoad = 'false')
              if (autoLoad && !loadingRef.current) {
                await loadData();
              }
            } catch (error) {
              console.error('Error loading columns:', error);
            }
          })();
        } else if (editMode) {
          const sampleColumns = ['column1', 'column2', 'column3'];
          setColumnDefs(createColumnDefs(sampleColumns, [])); // no data initially
          setColumns(sampleColumns);
          setRowData([]); // empty data
        }
      };
      // Keep the authored SQL synchronous; debounce only its editor execution.
      if (queryEdit) {
        const timer = setTimeout(refresh, 500);
        return () => clearTimeout(timer);
      }
      refresh();
    }
  }, [
    component.dataSource,
    (component as any).dataset,
    component.properties?.query,
    component.properties?.queryName,
    component.properties?._reloadTimestamp,
    editMode,
    loading,
    loadColumns,
    loadData,
    sourceInputsKey
  ]);

  // REMOVED: columns are now set directly from API data, not from filtered columnDefs

  // REMOVED: This effect was causing columns to disappear on config changes

  // Named page query: take the rows straight from the store. Reactive rather
  // than tied to a load order - the layer's definitions only become available
  // after the page has been assembled, so a one-off load in the mount effect
  // comes too early.
  useEffect(() => {
    if (!component.properties?.queryName || !pageQuery.exists) return;
    setRowData(pageQuery.data);
    // The loaded count is not the result, but the limit belongs to the named query: a notice without a "load more" button.
    setLoadState({ truncated: pageQuery.truncated, limit: null });
    if (pageQuery.data.length > 0) {
      setColumnDataTypes(detectColumnDataTypes(pageQuery.data));
      if (columnDefs.length === 0) {
        void loadColumns();
      }
    }
    setError(pageQuery.error);
  }, [component.properties?.queryName, pageQuery.exists, pageQuery.data, pageQuery.error, pageQuery.truncated]);
}
