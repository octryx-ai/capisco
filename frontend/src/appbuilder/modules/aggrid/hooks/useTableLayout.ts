import { useEffect, useMemo, useState } from 'react';
import { ColDef } from 'ag-grid-community';
import { FilterTab } from '../../../types/UserSettings';

interface UseTableLayoutParams {
  activeTabId: string;
  systemFilterTabs: FilterTab[];
  tableSettings: any[];
  columnDefs: ColDef[];
  activeFilters: any[];
  isDefaultTab: (tabId: string) => boolean;
  setHasUnsavedChanges: (value: boolean) => void;
}

export interface TableLayoutState {
  columnOrder?: string[];
  hiddenColumns?: string[];
  columnWidths?: Record<string, number>;
  pinnedColumns?: { left?: string[]; right?: string[] };
  sortConfig?: any[];
}

export interface UseTableLayoutResult {
  tableLayoutCache: Record<string, TableLayoutState>;
  setTableLayoutCache: React.Dispatch<React.SetStateAction<Record<string, TableLayoutState>>>;
  currentLayout: TableLayoutState | null;
  setCurrentLayout: React.Dispatch<React.SetStateAction<TableLayoutState | null>>;
}

export const useTableLayout = ({
  activeTabId,
  systemFilterTabs,
  tableSettings,
  columnDefs,
  activeFilters,
  isDefaultTab,
  setHasUnsavedChanges
}: UseTableLayoutParams): UseTableLayoutResult => {
  const [tableLayoutCache, setTableLayoutCache] = useState<Record<string, TableLayoutState>>({});
  const [currentLayout, setCurrentLayout] = useState<TableLayoutState | null>(null);

  const buildBaseline = useMemo(() => {
    try {
      const columnOrder = (columnDefs || [])
        .map((definition: any) => definition.field || definition.colId)
        .filter(Boolean);
      const hiddenColumns = (columnDefs || [])
        .filter((definition: any) => definition.hide === true)
        .map((definition: any) => definition.field || definition.colId)
        .filter(Boolean);
      const columnWidths: Record<string, number> = {};
      (columnDefs || []).forEach((definition: any) => {
        const id = definition.field || definition.colId;
        if (id && definition.width) {
          columnWidths[id] = definition.width;
        }
      });
      const left = (columnDefs || [])
        .filter((definition: any) => definition.pinned === 'left')
        .map((definition: any) => definition.field || definition.colId)
        .filter(Boolean);
      const right = (columnDefs || [])
        .filter((definition: any) => definition.pinned === 'right')
        .map((definition: any) => definition.field || definition.colId)
        .filter(Boolean);
      return { columnOrder, hiddenColumns, columnWidths, pinnedColumns: { left, right }, sortConfig: [] };
    } catch {
      return { columnOrder: [], hiddenColumns: [], columnWidths: {}, pinnedColumns: { left: [], right: [] }, sortConfig: [] };
    }
  }, [columnDefs]);

  useEffect(() => {
    if (!tableSettings || tableSettings.length === 0) return;

    const activeTab = systemFilterTabs.find(tab => tab.id === activeTabId);
    if (!activeTab) return;

    if (tableLayoutCache[activeTabId]) {
      setCurrentLayout(tableLayoutCache[activeTabId]);
      return;
    }

    if (activeTabId !== 'default') {
      const tabSetting = tableSettings.find((setting: any) => setting.settingName === activeTab.name);
      const settings = tabSetting?.settings || buildBaseline;
      setTableLayoutCache(prev => ({ ...prev, [activeTabId]: settings }));
      setCurrentLayout(settings);
    } else {
      const defaultSetting = tableSettings.find((setting: any) => setting.isDefault)
        || tableSettings.find((setting: any) => (setting.settingName || '').toLowerCase() === 'default');
      const settings = defaultSetting?.settings || buildBaseline;
      setTableLayoutCache(prev => ({ ...prev, [activeTabId]: settings }));
      setCurrentLayout(settings);
    }
  }, [tableSettings, activeTabId, systemFilterTabs, buildBaseline, tableLayoutCache]);

  useEffect(() => {
    const currentTab = systemFilterTabs.find(tab => tab.id === activeTabId);
    if (currentTab && !isDefaultTab(activeTabId)) {
      const currentFilters = JSON.stringify(
        activeFilters
          .filter((filter: any) => filter.source === 'system')
          .sort((a: any, b: any) => a.column.localeCompare(b.column))
      );
      const tabFilters = JSON.stringify(
        (currentTab.filters || []).sort((a: any, b: any) => a.column.localeCompare(b.column))
      );
      setHasUnsavedChanges(currentFilters !== tabFilters);
    } else {
      setHasUnsavedChanges(false);
    }
  }, [activeFilters, systemFilterTabs, activeTabId, isDefaultTab, setHasUnsavedChanges]);

  return {
    tableLayoutCache,
    setTableLayoutCache,
    currentLayout,
    setCurrentLayout
  };
};
