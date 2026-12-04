import type { FilterTag as SettingsFilterTag } from '../../../types/UserSettings';
import type { TableSetting } from '../../../types/UserSettings';
import type { TableLayoutState } from '../hooks/useTableLayout';
import type { TFunction } from 'i18next';
import type { ContainerComponent } from '../../../types/component';
import React, { useCallback } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import { ColumnConfig, FilterTag } from '../shared/types';
import { userSettingsService } from '../../../services/UserSettingsService';
import { FilterTab } from '../../../types/UserSettings';
import { showToast } from '../../../utils/toast';
import { columnChooserState, privateViewNameAvailable } from '../shared/columnAudience';

interface UseTableColumnPreferencesOptions {
  dialogOrder: string[];
  dialogVisibility: Record<string, boolean>;
  getCurrentTableSettings: () => {
    columnOrder: string[];
    hiddenColumns: string[];
    columnWidths: { [k: string]: any };
    pinnedColumns: { left: any; right: any };
    sortConfig: any;
  };
  safeColumnSettings: (settings: any) => {
    columnOrder: string[];
    hiddenColumns: string[];
    columnWidths: { [k: string]: any };
    pinnedColumns: { left: any; right: any };
    sortConfig: any;
  };
  setTableLayoutCache: React.Dispatch<React.SetStateAction<Record<string, TableLayoutState>>>;
  activeTabId: string;
  setCurrentLayout: React.Dispatch<React.SetStateAction<TableLayoutState>>;
  gridRef: React.MutableRefObject<AgGridReact<any>>;
  setDialogOrder: React.Dispatch<React.SetStateAction<string[]>>;
  setDialogVisibility: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setHasUnsavedChanges: React.Dispatch<React.SetStateAction<boolean>>;
  setColumnDialogVersion: React.Dispatch<React.SetStateAction<number>>;
  systemFilterTabs: FilterTab[];
  columnViewName: string;
  t: TFunction<'translation', undefined>;
  resolvedPageId: any;
  component: ContainerComponent;
  activeFilters: FilterTag[];
  loadFilterSets: () => Promise<void>;
  loadTableSettings: () => Promise<void>;
  saveTableSetting: (name: string, settings: any, isDefault?: boolean) => Promise<void>;
  setActiveTabId: React.Dispatch<React.SetStateAction<string>>;
  setShowColumnSettingsDialog: React.Dispatch<React.SetStateAction<boolean>>;
  tableLayoutCache: Record<string, TableLayoutState>;
  tableSettings: TableSetting[];
  columnDefs: ColDef<any, any>[];
  getColumnConfigs: () => Record<string, ColumnConfig>;
  setColumnSearchTerm: React.Dispatch<React.SetStateAction<string>>;
  setColumnViewName: React.Dispatch<React.SetStateAction<string>>;
  setColumnFilterMode: React.Dispatch<React.SetStateAction<'all' | 'visible' | 'hidden'>>;
}

export function useTableColumnPreferences({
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
}: UseTableColumnPreferencesOptions) {
  // Build settings object from dialog state and merge into cache for active tab
  const persistDialogToCache = useCallback(
    (nextOrder: string[] | null, nextVisibility: Record<string, boolean>) => {
      const order = (nextOrder && nextOrder.length ? nextOrder : dialogOrder) || [];
      const vis = nextVisibility || dialogVisibility;
      const hiddenColumns = order.filter(id => vis[id] === false);
      console.log('💾 persistDialogToCache called - hidden columns:', hiddenColumns.length, hiddenColumns.slice(0, 5));
      const current = getCurrentTableSettings();
      const updated = safeColumnSettings({
        ...current,
        columnOrder: order,
        hiddenColumns
      });
      setTableLayoutCache(prev => ({ ...prev, [activeTabId]: updated }));
      setCurrentLayout(updated);
      console.log('✅ Cache updated for tab:', activeTabId, 'hidden:', hiddenColumns.length);
    },
    [dialogOrder, dialogVisibility, getCurrentTableSettings, safeColumnSettings, activeTabId]
  );

  // Apply full dialog state to the grid (order + visibility) in one shot
  const applyDialogStateToGrid = useCallback(
    (orderArg?: string[] | null, visibilityArg?: Record<string, boolean>) => {
      const api: any = gridRef.current?.api;
      if (!api) return;
      const order = (orderArg && orderArg.length ? orderArg : dialogOrder) || [];
      const vis = visibilityArg || dialogVisibility;
      try {
        const safe = safeColumnSettings({ columnOrder: order, hiddenColumns: order.filter(id => vis[id] === false) });
        const state = safe.columnOrder.map(id => ({ colId: id, hide: safe.hiddenColumns.includes(id) }));
        api.applyColumnState?.({ state, applyOrder: true });
        // DON'T update currentLayout here - it causes conflicts with cached settings
        // currentLayout should only be updated from cache or explicit dialog saves
      } catch (e) {
        console.warn('applyDialogStateToGrid failed:', e);
      }
    },
    [dialogOrder, dialogVisibility, safeColumnSettings]
  );

  // Event-handler transaction: state updaters remain pure, including StrictMode.
  const commitDialogState = useCallback(
    (order: string[], visibility: Record<string, boolean>) => {
      applyDialogStateToGrid(order, visibility);
      persistDialogToCache(order, visibility);
      setDialogOrder(order);
      setDialogVisibility(visibility);
      if (activeTabId !== 'default') setHasUnsavedChanges(true);
      setColumnDialogVersion(version => version + 1);
    },
    [applyDialogStateToGrid, persistDialogToCache, activeTabId]
  );

  // Save current dialog state as table setting for active tab
  const handleSaveDialogSettings = useCallback(async () => {
    try {
      // Ensure grid reflects dialog state
      applyDialogStateToGrid(dialogOrder, dialogVisibility);
      // Persist to local cache
      persistDialogToCache(dialogOrder, dialogVisibility);

      // Determine setting name and default flag
      const activeTab = systemFilterTabs.find(t => t.id === activeTabId);
      const newName = columnViewName.trim();
      if (newName && !privateViewNameAvailable(newName, systemFilterTabs))
        throw new Error(t('table.viewNameExists', { defaultValue: 'An existing view already has this name.' }));
      const settingName = newName || (activeTabId !== 'default' && activeTab ? activeTab.name : 'Default');
      const isDefault = !newName && activeTabId === 'default';

      // Build settings directly from dialog state instead of reading from grid
      const order = dialogOrder || [];
      const vis = dialogVisibility || {};
      const hiddenColumns = order.filter(id => vis[id] === false);

      // Get current widths and pinning from grid
      const api: any = gridRef.current?.api;
      let columnWidths: Record<string, number> = {};
      let pinnedLeft: string[] = [];
      let pinnedRight: string[] = [];

      if (api) {
        try {
          const columnState = api.getColumnState();
          columnState.forEach((col: any) => {
            if (col.width) columnWidths[col.colId] = col.width;
            if (col.pinned === 'left') pinnedLeft.push(col.colId);
            if (col.pinned === 'right') pinnedRight.push(col.colId);
          });
        } catch (e) {
          console.warn('Could not get column state for saving:', e);
        }
      }

      const settingsToSave = {
        columnOrder: order,
        hiddenColumns,
        columnWidths,
        pinnedColumns: { left: pinnedLeft, right: pinnedRight },
        sortConfig: getCurrentTableSettings().sortConfig
      };

      console.log('💾 Saving dialog-based settings:', settingsToSave);
      const savedSettings = safeColumnSettings(settingsToSave);
      if (newName) {
        await userSettingsService.savePrivateView(
          resolvedPageId,
          component.id,
          newName,
          activeFilters.filter(filter => filter.source === 'system') as SettingsFilterTag[],
          savedSettings
        );
        await Promise.all([loadFilterSets(), loadTableSettings()]);
      } else await saveTableSetting(settingName, savedSettings, isDefault);
      if (newName) setActiveTabId(newName);

      // Update cache with saved settings
      setTableLayoutCache(prev => ({ ...prev, [newName || activeTabId]: savedSettings }));
      setCurrentLayout(savedSettings);
      setHasUnsavedChanges(false);
      console.log(`💾 Table settings saved for "${settingName}" (default=${isDefault})`);
      setShowColumnSettingsDialog(false);
    } catch (e) {
      console.error('Failed to save dialog table settings:', e);
      showToast(
        t('table.columnSettingsSaveFailed', {
          defaultValue: 'Saving the column settings failed: {{detail}}',
          detail: (e as Error).message
        }),
        'error'
      );
    }
  }, [
    applyDialogStateToGrid,
    dialogOrder,
    dialogVisibility,
    persistDialogToCache,
    systemFilterTabs,
    activeTabId,
    getCurrentTableSettings,
    saveTableSetting,
    safeColumnSettings,
    columnViewName,
    activeFilters,
    setCurrentLayout,
    resolvedPageId,
    component.id,
    loadFilterSets,
    loadTableSettings
  ]);

  // Handler for opening column settings dialog
  // Helper to resolve active table setting for visibility baseline (prefer cache)
  const resolveActiveTableSetting = useCallback(() => {
    const activeTab = systemFilterTabs.find(t => t.id === activeTabId);
    if (!activeTab) return null as any;
    // Prefer cached per-tab layout
    const cached = tableLayoutCache[activeTabId];
    if (cached) return { settings: cached } as any;
    if (activeTabId !== 'default') return tableSettings?.find((s: any) => s.settingName === activeTab.name) || null;
    return tableSettings?.find((s: any) => s.isDefault) || tableSettings?.find((s: any) => (s.settingName || '').toLowerCase() === 'default') || null;
  }, [systemFilterTabs, activeTabId, tableSettings, tableLayoutCache]);

  const handleColumnSettings = useCallback(() => {
    // Normalize the saved policy BEFORE appending newly configured fields.
    // Otherwise an optional field absent from an old view looks selected.
    const saved = resolveActiveTableSetting();
    const baseline = gridRef.current?.api ? getCurrentTableSettings() : saved?.settings || saved || getCurrentTableSettings();
    const { order, visibility } = columnChooserState(baseline, columnDefs || [], getColumnConfigs());
    setDialogOrder(order);
    setDialogVisibility(visibility);
    setColumnSearchTerm('');
    setColumnViewName('');
    setColumnFilterMode('all');
    setColumnDialogVersion(v => v + 1);
    setShowColumnSettingsDialog(true);
  }, [resolveActiveTableSetting, getCurrentTableSettings, columnDefs, getColumnConfigs]);

  return {
    handleColumnSettings,
    commitDialogState,
    handleSaveDialogSettings
  };
}
