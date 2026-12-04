import { useState, useCallback, useEffect } from 'react';
import { userSettingsService } from '../services/UserSettingsService';
import { FilterSet, TableSetting, UserSetting, SettingType, FilterTag } from '../types/UserSettings';
import { translate } from '../utils/translate';

interface UseUserSettingsResult {
  // Filter Sets
  filterSets: FilterSet[];
  loadingFilterSets: boolean;
  errorFilterSets: string | null;
  loadFilterSets: () => Promise<void>;
  saveFilterSet: (
    name: string,
    filters: FilterTag[],
    isDefault?: boolean,
    shared?: boolean,
    sharedAccess?: 'VIEW' | 'WRITE',
    tenantId?: number,
    tenantIds?: number[]
  ) => Promise<void>;
  updateFilterSet: (
    name: string,
    filters: FilterTag[],
    isDefault?: boolean,
    shared?: boolean,
    sharedAccess?: 'VIEW' | 'WRITE',
    tenantId?: number,
    tenantIds?: number[]
  ) => Promise<void>;
  deleteFilterSet: (name: string) => Promise<void>;

  // Table Settings
  tableSettings: TableSetting[];
  loadingTableSettings: boolean;
  errorTableSettings: string | null;
  loadTableSettings: () => Promise<void>;
  saveTableSetting: (name: string, settings: any, isDefault?: boolean) => Promise<void>;

  // Generic Settings
  settings: UserSetting[];
  loadingSettings: boolean;
  errorSettings: string | null;
  loadSettings: (settingType: SettingType) => Promise<void>;
  saveSetting: (settingType: SettingType, name: string, value: any, isDefault?: boolean) => Promise<void>;
  setAsDefault: (settingType: SettingType, name: string) => Promise<void>;

  // Utils
  clearCache: () => void;
}

// pageId may be undefined (the page is not known yet). Then neither read nor
// write calls are made - better no settings than settings stored under the
// wrong page.
export const useUserSettings = (pageId: number | undefined, componentId: string): UseUserSettingsResult => {
  // Filter Sets State
  const [filterSets, setFilterSets] = useState<FilterSet[]>([]);
  const [loadingFilterSets, setLoadingFilterSets] = useState(false);
  const [errorFilterSets, setErrorFilterSets] = useState<string | null>(null);

  // Table Settings State
  const [tableSettings, setTableSettings] = useState<TableSetting[]>([]);
  const [loadingTableSettings, setLoadingTableSettings] = useState(false);
  const [errorTableSettings, setErrorTableSettings] = useState<string | null>(null);

  // Generic Settings State
  const [settings, setSettings] = useState<UserSetting[]>([]);
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [errorSettings, setErrorSettings] = useState<string | null>(null);

  // Writing without a page id is not allowed, so settings never end up under
  // someone else's page.
  const requirePageId = useCallback((): number => {
    if (!pageId) {
      throw new Error(translate('editor.userSettingsNeedPageId', 'The user settings need a page id (pageId is missing)'));
    }
    return pageId;
  }, [pageId]);

  // Filter Sets Functions
  const loadFilterSets = useCallback(async () => {
    if (!pageId || !componentId) return;

    setLoadingFilterSets(true);
    setErrorFilterSets(null);
    try {
      const sets = await userSettingsService.getFilterSets(pageId, componentId);
      setFilterSets(sets);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : translate('userSettings.loadFilterSetsFailed', 'Failed to load filter sets');
      setErrorFilterSets(errorMessage);
      console.error('Error loading filter sets:', error);
    } finally {
      setLoadingFilterSets(false);
    }
  }, [pageId, componentId]);

  const saveFilterSet = useCallback(
    async (
      name: string,
      filters: FilterTag[],
      isDefault = false,
      shared?: boolean,
      sharedAccess?: 'VIEW' | 'WRITE',
      tenantId?: number,
      tenantIds?: number[]
    ) => {
      try {
        await userSettingsService.saveFilterSet(requirePageId(), componentId, name, filters, isDefault, shared, sharedAccess, tenantId, tenantIds);
        await loadFilterSets(); // Reload to get updated data
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : translate('userSettings.saveFilterSetFailed', 'Failed to save filter set');
        setErrorFilterSets(errorMessage);
        throw error;
      }
    },
    [pageId, componentId, loadFilterSets, requirePageId]
  );

  const updateFilterSet = useCallback(
    async (
      name: string,
      filters: FilterTag[],
      isDefault?: boolean,
      shared?: boolean,
      sharedAccess?: 'VIEW' | 'WRITE',
      tenantId?: number,
      tenantIds?: number[]
    ) => {
      try {
        await userSettingsService.updateFilterSet(requirePageId(), componentId, name, filters, isDefault, shared, sharedAccess, tenantId, tenantIds);
        await loadFilterSets(); // Reload to get updated data
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : translate('userSettings.updateFilterSetFailed', 'Failed to update filter set');
        setErrorFilterSets(errorMessage);
        throw error;
      }
    },
    [pageId, componentId, loadFilterSets, requirePageId]
  );

  const deleteFilterSet = useCallback(
    async (name: string) => {
      try {
        await userSettingsService.deleteFilterSet(requirePageId(), componentId, name);
        await loadFilterSets(); // Reload to get updated data
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : translate('userSettings.deleteFilterSetFailed', 'Failed to delete filter set');
        setErrorFilterSets(errorMessage);
        throw error;
      }
    },
    [pageId, componentId, loadFilterSets, requirePageId]
  );

  // Table Settings Functions
  const loadTableSettings = useCallback(async () => {
    if (!pageId || !componentId) return;

    setLoadingTableSettings(true);
    setErrorTableSettings(null);
    try {
      const settings = await userSettingsService.getTableSettings(pageId, componentId);
      setTableSettings(settings);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : translate('userSettings.loadTableSettingsFailed', 'Failed to load table settings');
      setErrorTableSettings(errorMessage);
      console.error('Error loading table settings:', error);
    } finally {
      setLoadingTableSettings(false);
    }
  }, [pageId, componentId]);

  const saveTableSetting = useCallback(
    async (name: string, settings: any, isDefault = false) => {
      try {
        await userSettingsService.saveTableSetting(requirePageId(), componentId, name, settings, isDefault);
        await loadTableSettings(); // Reload to get updated data
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : translate('userSettings.saveTableSettingFailed', 'Failed to save table setting');
        setErrorTableSettings(errorMessage);
        throw error;
      }
    },
    [pageId, componentId, loadTableSettings, requirePageId]
  );

  // Generic Settings Functions
  const loadSettings = useCallback(
    async (settingType: SettingType) => {
      if (!pageId || !componentId) return;

      setLoadingSettings(true);
      setErrorSettings(null);
      try {
        const settingsData = await userSettingsService.getSettings(pageId, componentId, settingType);
        setSettings(settingsData);
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : translate('userSettings.loadSettingsFailed', 'Failed to load {{type}} settings', { type: settingType });
        setErrorSettings(errorMessage);
        console.error(`Error loading ${settingType} settings:`, error);
      } finally {
        setLoadingSettings(false);
      }
    },
    [pageId, componentId]
  );

  const saveSetting = useCallback(
    async (settingType: SettingType, name: string, value: any, isDefault = false) => {
      try {
        await userSettingsService.saveSetting(requirePageId(), componentId, settingType, name, value, isDefault);
        await loadSettings(settingType); // Reload to get updated data
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : translate('userSettings.saveSettingFailed', 'Failed to save {{type}} setting', { type: settingType });
        setErrorSettings(errorMessage);
        throw error;
      }
    },
    [pageId, componentId, loadSettings, requirePageId]
  );

  const setAsDefault = useCallback(
    async (settingType: SettingType, name: string) => {
      try {
        await userSettingsService.setAsDefault(requirePageId(), componentId, settingType, name);
        await loadSettings(settingType); // Reload to get updated data
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : translate('userSettings.setDefaultFailed', 'Failed to set as default');
        setErrorSettings(errorMessage);
        throw error;
      }
    },
    [pageId, componentId, loadSettings, requirePageId]
  );

  // Utility Functions
  const clearCache = useCallback(() => {
    if (!pageId) return;
    userSettingsService.clearCacheForComponent(pageId, componentId);
  }, [pageId, componentId]);

  // Auto-load filter sets on mount
  useEffect(() => {
    if (pageId && componentId) {
      loadFilterSets();
    }
  }, [loadFilterSets, pageId, componentId]);

  return {
    // Filter Sets
    filterSets,
    loadingFilterSets,
    errorFilterSets,
    loadFilterSets,
    saveFilterSet,
    updateFilterSet,
    deleteFilterSet,

    // Table Settings
    tableSettings,
    loadingTableSettings,
    errorTableSettings,
    loadTableSettings,
    saveTableSetting,

    // Generic Settings
    settings,
    loadingSettings,
    errorSettings,
    loadSettings,
    saveSetting,
    setAsDefault,

    // Utils
    clearCache
  };
};

export default useUserSettings;
