import type { useUserSettings } from '../../../hooks/useUserSettings';
import type { FilterTag as SettingsFilterTag } from '../../../types/UserSettings';
import type { TableLayoutState } from '../hooks/useTableLayout';
import type { FilterSet } from '../../../types/UserSettings';
import type { useGridLocale } from '../hooks/useGridLocale';
import type { TFunction } from 'i18next';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import { ColumnConfig, FilterTag } from '../shared/types';
import { FilterTab } from '../../../types/UserSettings';
import { showToast } from '../../../utils/toast';
import { defaultFilterTags } from '../utils/defaultFilterTags';
import { selectableColumnIds, constrainColumnSettings } from '../shared/columnAudience';
import { useColumnLayoutRestore } from '../hooks/useColumnLayoutRestore';

interface UseTableSavedViewsOptions {
  activeTabId: string;
  getStandardFilters: () => any[];
  getDefaultSystemFilters: () => any[];
  getColumnConfigs: () => Record<string, ColumnConfig>;
  t: TFunction<'translation', undefined>;
  filterSets: FilterSet[];
  setSystemFilterTabs: React.Dispatch<React.SetStateAction<FilterTab[]>>;
  columnDefs: ColDef<any, any>[];
  currentLayout: TableLayoutState;
  editMode: boolean;
  inBuilder: boolean;
  setActiveTabId: React.Dispatch<React.SetStateAction<string>>;
  systemFilterTabs: FilterTab[];
  activeFilters: FilterTag[];
  setRowData: React.Dispatch<React.SetStateAction<any[]>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
  gridRef: React.MutableRefObject<AgGridReact<any>>;
  setActiveFilters: React.Dispatch<React.SetStateAction<FilterTag[]>>;
  setHasUnsavedChanges: React.Dispatch<React.SetStateAction<boolean>>;
  tableLayoutCache: Record<string, TableLayoutState>;
  setCurrentLayout: React.Dispatch<React.SetStateAction<TableLayoutState>>;
  gridLocale: ReturnType<typeof useGridLocale>;
  saveFilterSet: ReturnType<typeof useUserSettings>['saveFilterSet'];
  saveTableSetting: (name: string, settings: any, isDefault?: boolean) => Promise<void>;
  setTableLayoutCache: React.Dispatch<React.SetStateAction<Record<string, TableLayoutState>>>;
  loadFilterSets: () => Promise<void>;
  deleteFilterSet: (name: string) => Promise<void>;
  updateFilterSet: ReturnType<typeof useUserSettings>['updateFilterSet'];
  loadingFilterSets: boolean;
  loadTableSettings: () => Promise<void>;
}

export function useTableSavedViews({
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
}: UseTableSavedViewsOptions) {
  const createDefaultTab = useCallback((): FilterTab => {
    return {
      id: 'default',
      name: 'Default',
      isDefault: true,
      isActive: activeTabId === 'default',
      filters: defaultFilterTags(getStandardFilters(), getDefaultSystemFilters(), getColumnConfigs()) as SettingsFilterTag[]
    };
  }, [activeTabId, getStandardFilters, getDefaultSystemFilters, getColumnConfigs]);

  const loadSystemFilterTabs = useCallback(async () => {
    try {
      const defaultTab = createDefaultTab();
      const userFilterSets = filterSets.map((set, index) => {
        const tabId = set.settingName && set.settingName.trim().length > 0 ? set.settingName : `custom_${index}`;
        return {
          id: tabId,
          name: set.settingName,
          isDefault: set.isDefault,
          isActive: activeTabId === tabId,
          filters: set.filters,
          shared: set.shared,
          sharedAccess: set.sharedAccess,
          ownerUserId: set.ownerUserId,
          sharedTenants: set.sharedTenants
        };
      });

      setSystemFilterTabs([defaultTab, ...userFilterSets]);
    } catch (error) {
      console.error('Error loading system filter tabs:', error);
    }
  }, [filterSets, createDefaultTab, activeTabId]);

  const safeColumnSettings = useCallback(settings => constrainColumnSettings(settings, columnDefs || [], getColumnConfigs()), [columnDefs, getColumnConfigs]);
  const chooserIds = useMemo(() => selectableColumnIds(columnDefs || [], getColumnConfigs()), [columnDefs, getColumnConfigs]);

  const layoutRestore = useColumnLayoutRestore({
    layout: currentLayout,
    columnDefs: columnDefs || [],
    configs: getColumnConfigs(),
    editMode: editMode || !!inBuilder
  });

  const handleTabChange = useCallback(
    (tabId: string) => {
      setActiveTabId(tabId);

      // A presentation-only view change keeps the already loaded rows.
      const nextTab = systemFilterTabs.find(tab => tab.id === tabId);
      const filtersChanged = JSON.stringify(activeFilters.filter(f => f.source === 'system')) !== JSON.stringify(nextTab?.filters || []);
      if (filtersChanged) setRowData([]);
      setError(null);

      const api: any = gridRef.current?.api;
      if (api) {
        try {
          if (typeof api.setFilterModel === 'function') {
            api.setFilterModel(null);
          }
          if (typeof api.setSortModel === 'function') {
            api.setSortModel([]);
          } else if (typeof api.applyColumnState === 'function') {
            // Fallback for newer AG Grid versions
            api.applyColumnState({ defaultState: { sort: null } });
          }
        } catch (e) {
          console.warn('Could not reset grid filters/sorting:', e);
        }
      }

      // Load filters for the selected tab
      const tab = systemFilterTabs.find(t => t.id === tabId);
      if (tab) {
        setActiveFilters(tab.filters as FilterTag[]);
        setHasUnsavedChanges(false);

        // Apply table settings for the tab from cache if available BEFORE loading data
        const cached = tableLayoutCache[tabId];
        if (cached) {
          setCurrentLayout(cached);
        }

        // DON'T auto-load data on tab change - user should explicitly click search
        // Data will be loaded when user clicks search button or applies filters
      }
    },
    [systemFilterTabs, activeFilters, tableLayoutCache]
  );

  // Build current table settings from AG Grid
  const getCurrentTableSettings = useCallback(() => {
    console.log('🔍 getCurrentTableSettings called');
    const api: any = gridRef.current?.api;

    if (!api) {
      console.log('⚠️ No API available, using fallback from columnDefs');
      // Fallback: return system baseline from columnDefs
      try {
        const defs: any[] = Array.isArray(columnDefs) ? (columnDefs as any[]) : [];
        const columnOrder = defs.map((d: any) => d.field || d.colId).filter(Boolean);
        const hiddenColumns = defs
          .filter((d: any) => d.hide === true)
          .map((d: any) => d.field || d.colId)
          .filter(Boolean);
        const columnWidths: Record<string, number> = {};
        defs.forEach((d: any) => {
          const id = d.field || d.colId;
          if (id && d.width) columnWidths[id] = d.width;
        });
        const left = defs
          .filter((d: any) => d.pinned === 'left')
          .map((d: any) => d.field || d.colId)
          .filter(Boolean);
        const right = defs
          .filter((d: any) => d.pinned === 'right')
          .map((d: any) => d.field || d.colId)
          .filter(Boolean);
        const fallbackSettings = { columnOrder, hiddenColumns, columnWidths, pinnedColumns: { left, right }, sortConfig: [] };
        console.log('📄 Fallback settings from columnDefs:', fallbackSettings);
        return safeColumnSettings(fallbackSettings);
      } catch {
        console.log('❌ Error in fallback, returning empty settings');
        return { columnOrder: [], hiddenColumns: [], columnWidths: {}, pinnedColumns: { left: [], right: [] }, sortConfig: [] };
      }
    }

    try {
      console.log('✅ AG Grid API available, capturing current state');

      // Use modern AG Grid API instead of deprecated columnApi
      const columnState = api.getColumnState?.() || [];
      console.log('📊 Column state:', columnState);

      // Get column order from columnState (this represents the current visual order)
      const columnOrder = columnState.map((col: any) => col.colId);
      console.log('🔢 Current column order from columnState:', columnOrder);

      const hiddenColumns = columnState.filter((col: any) => col.hide === true).map((col: any) => col.colId);
      console.log('👁️ Hidden columns:', hiddenColumns);

      const columnWidths: Record<string, number> = {};
      columnState.forEach((col: any) => {
        if (col.width) {
          columnWidths[col.colId] = col.width;
        }
      });
      console.log('📏 Column widths:', columnWidths);

      const pinnedLeft = columnState.filter((col: any) => col.pinned === 'left').map((col: any) => col.colId);
      const pinnedRight = columnState.filter((col: any) => col.pinned === 'right').map((col: any) => col.colId);
      console.log('📌 Pinned columns - Left:', pinnedLeft, 'Right:', pinnedRight);

      const sortConfig = columnState
        .filter(col => col.sort === 'asc' || col.sort === 'desc')
        .map(col => ({ colId: col.colId, sort: col.sort, sortIndex: col.sortIndex }));
      console.log('🔽 Sort config:', sortConfig);

      const currentSettings = { columnOrder, hiddenColumns, columnWidths, pinnedColumns: { left: pinnedLeft, right: pinnedRight }, sortConfig };
      console.log('💾 Final current table settings:', currentSettings);

      return safeColumnSettings(currentSettings);
    } catch (e) {
      console.warn('❌ Could not capture table settings:', e);
      return { columnOrder: [], hiddenColumns: [], columnWidths: {}, pinnedColumns: { left: [], right: [] }, sortConfig: [] };
    }
  }, [columnDefs, safeColumnSettings]);

  // Mark as having unsaved changes when table layout changes (only for custom tabs)
  const markLayoutDirty = useCallback(
    (event?: any) => {
      if (
        gridLocale.ignoreEvent(event?.api) ||
        layoutRestore.restoring.current ||
        ['api', 'gridInitializing', 'sizeColumnsToFit', 'flex'].includes(event?.source)
      )
        return;
      if (activeTabId !== 'default') {
        setHasUnsavedChanges(true);
      }
    },
    [activeTabId, gridLocale.ignoreEvent]
  );

  const handleCreateTab = useCallback(
    async (name: string, shared: boolean) => {
      if (!name?.trim()) return;

      try {
        const cleanName = name.trim();
        const systemFilters = activeFilters.filter(f => f.source === 'system').map(filter => JSON.parse(JSON.stringify(filter)) as FilterTag);
        const layoutSnapshot = getCurrentTableSettings();

        await saveFilterSet(cleanName, systemFilters as SettingsFilterTag[], false, shared);
        await saveTableSetting(cleanName, layoutSnapshot, false);

        setActiveTabId(cleanName);
        setActiveFilters(systemFilters);
        setCurrentLayout(layoutSnapshot);
        setTableLayoutCache(prev => ({ ...prev, [cleanName]: layoutSnapshot }));
        setSystemFilterTabs(prev => {
          const defaultEntry = { ...createDefaultTab(), isActive: false };
          const existingTabs = prev.filter(tab => tab.id !== 'default' && tab.id !== cleanName).map(tab => ({ ...tab, isActive: false }));
          const newTab: FilterTab = {
            id: cleanName,
            name: cleanName,
            isDefault: false,
            isActive: true,
            filters: systemFilters as SettingsFilterTag[],
            shared,
            sharedAccess: undefined,
            ownerUserId: undefined,
            sharedTenants: undefined
          };
          return [defaultEntry, ...existingTabs, newTab];
        });

        await loadFilterSets();
        setHasUnsavedChanges(false);
      } catch (error) {
        console.error('Error creating tab:', error);
        showToast(t('table.createTabFailed', { defaultValue: 'Failed to create tab: {{reason}}', reason: (error as Error).message }), 'error');
      }
    },
    [
      activeFilters,
      saveFilterSet,
      saveTableSetting,
      getCurrentTableSettings,
      loadFilterSets,
      setActiveFilters,
      setCurrentLayout,
      setTableLayoutCache,
      createDefaultTab
    ]
  );

  const handleRenameTab = useCallback(
    async (tabId: string, newName: string) => {
      if (tabId === 'default') return;
      try {
        const tab = systemFilterTabs.find(t => t.id === tabId);
        if (!tab) return;
        const systemFilters = tab.filters.filter(f => f.source === 'system');

        // Save as new setting with the new name (both filters and table settings)
        const cleanName = newName.trim();
        await saveFilterSet(cleanName, systemFilters, !!tab.isDefault, tab.shared, tab.sharedAccess as any);
        await saveTableSetting(cleanName, getCurrentTableSettings(), !!tab.isDefault);

        // Delete the old setting
        await deleteFilterSet(tab.name);

        await loadFilterSets();
        // Don't reload table settings when renaming - keep current visual state
        await loadSystemFilterTabs();
      } catch (error) {
        console.error('Error renaming tab:', error);
        showToast(t('table.renameTabFailed', { defaultValue: 'Failed to rename tab: {{reason}}', reason: (error as Error).message }), 'error');
      }
    },
    [systemFilterTabs, saveFilterSet, saveTableSetting, deleteFilterSet, getCurrentTableSettings, loadFilterSets, loadSystemFilterTabs]
  );

  const handleDeleteTab = useCallback(
    async (tabId: string) => {
      if (tabId === 'default') return;

      try {
        const tab = systemFilterTabs.find(t => t.id === tabId);
        if (tab) {
          await deleteFilterSet(tab.name);
          await loadSystemFilterTabs();

          // Switch to default tab if current tab is deleted
          if (activeTabId === tabId) {
            setActiveTabId('default');
          }
        }
      } catch (error) {
        console.error('Error deleting tab:', error);
        showToast(t('table.deleteTabFailed', { defaultValue: 'Failed to delete tab: {{reason}}', reason: (error as Error).message }), 'error');
      }
    },
    [systemFilterTabs, deleteFilterSet, loadSystemFilterTabs, activeTabId]
  );

  const handleSaveCurrentFilters = useCallback(
    async (opts?: { shared?: boolean; access?: 'VIEW' | 'WRITE'; tenantId?: number; tenantIds?: number[] }) => {
      // Overwrite the active custom tab with current system filters AND table settings
      if (activeTabId === 'default') return; // handled by tabs as create
      const tab = systemFilterTabs.find(t => t.id === activeTabId);
      if (!tab) return;
      try {
        const systemFilters = activeFilters.filter(f => f.source === 'system');

        const tableSettingsToSave = getCurrentTableSettings();

        // Save both filters and table settings
        await updateFilterSet(tab.name, systemFilters as SettingsFilterTag[], !!tab.isDefault, opts?.shared, opts?.access, opts?.tenantId, opts?.tenantIds);
        await saveTableSetting(tab.name, tableSettingsToSave, !!tab.isDefault);
        setTableLayoutCache(prev => ({ ...prev, [activeTabId]: tableSettingsToSave }));
        setCurrentLayout(tableSettingsToSave);

        // Reload filters but NOT table settings (keep current visual state)
        await loadFilterSets();
        await loadSystemFilterTabs();
        setHasUnsavedChanges(false);

        console.log(`Saved both filters and table settings for tab "${tab.name}"`);
      } catch (error) {
        console.error('Error saving current filters and table settings to tab:', error);
        showToast(
          t('table.saveTabFailed', { defaultValue: 'Failed to save the current filters and table settings: {{reason}}', reason: (error as Error).message }),
          'error'
        );
      }
    },
    [
      activeTabId,
      systemFilterTabs,
      activeFilters,
      updateFilterSet,
      saveTableSetting,
      tableLayoutCache,
      getCurrentTableSettings,
      loadFilterSets,
      loadSystemFilterTabs
    ]
  );

  // Load system filter tabs when filterSets change
  useEffect(() => {
    if (filterSets && !loadingFilterSets) {
      loadSystemFilterTabs();
    }
  }, [filterSets, loadingFilterSets, loadSystemFilterTabs]);

  // Ensure table settings are loaded ONLY ONCE at startup
  const [tableSettingsLoaded, setTableSettingsLoaded] = useState(false);
  useEffect(() => {
    if (!tableSettingsLoaded) {
      loadTableSettings().then(() => {
        setTableSettingsLoaded(true);
        console.log('📋 Table settings loaded once and cached');
      });
    }
  }, [loadTableSettings, tableSettingsLoaded]);

  return {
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
  };
}
