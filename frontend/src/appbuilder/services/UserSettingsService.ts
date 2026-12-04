import { getBackendUrl, getAuthHeaders } from '../utils/backend';
import { UserSetting, FilterSet, TableSetting, CreateSettingRequest, UpdateSettingRequest, ApiResponse, SettingType, FilterTag } from '../types/UserSettings';

class UserSettingsService {
  private cache = new Map<string, any>();
  private identity = '';
  private scope = 0;
  private revisions = new Map<string, number>();
  private ensureIdentity(): void {
    const identity = JSON.stringify([getBackendUrl(), localStorage.getItem('auth_token'), localStorage.getItem('user_data')]);
    if (identity !== this.identity) {
      this.identity = identity;
      this.clearCache();
    }
  }
  private requireCurrentScope(key: string): void {
    this.ensureIdentity();
    if (!key.endsWith(`|scope:${this.scope}`)) throw new Error('The signed-in user changed. Reload your views.');
    const revision = key.match(/^(.*)\|revision:(\d+)\|scope:/);
    if (revision && Number(revision[2]) !== this.revisions.get(revision[1])) throw new Error('The saved views changed. Reload your views.');
  }
  private readonly CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

  private getCacheKey(pageId: number, componentId: string, settingType: string, settingName?: string): string {
    this.ensureIdentity();
    const base = `${pageId}_${componentId}_${settingType}${settingName ? `_${settingName}` : ''}`;
    if (!this.revisions.has(base)) this.revisions.set(base, 0);
    return `${base}|revision:${this.revisions.get(base)}|scope:${this.scope}`;
  }

  private isCacheValid(cacheEntry: any): boolean {
    return cacheEntry && Date.now() - cacheEntry.timestamp < this.CACHE_DURATION;
  }

  private setCache(key: string, data: any): void {
    this.requireCurrentScope(key);
    this.cache.set(key, { data, timestamp: Date.now() });
  }

  private getCache(key: string): any {
    const cacheEntry = this.cache.get(key);
    if (this.isCacheValid(cacheEntry)) {
      return cacheEntry.data;
    }
    this.cache.delete(key);
    return null;
  }

  private clearCacheByPrefix(prefix: string): void {
    // Old prefetches must neither be joined nor overwrite a successful save.
    for (const [key, revision] of this.revisions) if (key.startsWith(prefix)) this.revisions.set(key, revision + 1);
    for (const requests of [this.inFlight, this.tableInFlight]) {
      for (const key of requests.keys()) if (key.startsWith(prefix)) requests.delete(key);
    }
    for (const [key] of this.cache) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  private async handleApiResponse<T>(response: Response): Promise<ApiResponse<T>> {
    if (!response.ok) {
      const errorText = await response.text();
      try {
        const errorData = JSON.parse(errorText);
        throw new Error(errorData.error || `Server returned status: ${response.status}`);
      } catch (jsonError) {
        throw new Error(`Server returned status: ${response.status} - ${response.statusText}`);
      }
    }
    return await response.json();
  }

  // Filter Settings
  /** Requests in flight, so a prefetch and the tile's own call share one round trip. */
  private inFlight = new Map<string, Promise<FilterSet[]>>();

  async getFilterSets(pageId: number, componentId: string): Promise<FilterSet[]> {
    const cacheKey = this.getCacheKey(pageId, componentId, 'FILTER');
    const cached = this.getCache(cacheKey);
    if (cached) {
      return cached;
    }
    const running = this.inFlight.get(cacheKey);
    if (running) return running;
    const run = this.fetchFilterSets(pageId, componentId, cacheKey).finally(() => this.inFlight.delete(cacheKey));
    this.inFlight.set(cacheKey, run);
    return run;
  }

  private async fetchFilterSets(pageId: number, componentId: string, cacheKey: string): Promise<FilterSet[]> {
    try {
      const response = await fetch(`${getBackendUrl()}/api/user-settings/pages/${pageId}/components/${componentId}/filters`, {
        credentials: 'include',
        headers: getAuthHeaders(false)
      });

      const result = await this.handleApiResponse<UserSetting[]>(response);
      if (!result.success || !result.data) {
        return [];
      }

      const filterSets: FilterSet[] = result.data.map(setting => ({
        settingName: setting.settingName,
        filters: JSON.parse(setting.settingValue || '[]') as FilterTag[],
        isDefault: setting.isDefault,
        createdAt: setting.createdAt,
        updatedAt: setting.updatedAt,
        shared: (setting as any).shared,
        ownerUserId: (setting as any).userId,
        sharedAccess: (setting as any).sharedAccess,
        sharedTenants: (() => {
          try {
            const raw = (setting as any).sharedTenants;
            if (!raw) return undefined;
            const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
            return Array.isArray(arr) ? arr.map((n: any) => Number(n)) : undefined;
          } catch {
            return undefined;
          }
        })()
      }));

      this.setCache(cacheKey, filterSets);
      return filterSets;
    } catch (error) {
      console.error('Error fetching filter sets:', error);
      throw error;
    }
  }

  async saveFilterSet(
    pageId: number,
    componentId: string,
    name: string,
    filters: FilterTag[],
    isDefault = false,
    shared?: boolean,
    sharedAccess?: 'VIEW' | 'WRITE',
    tenantId?: number,
    tenantIds?: number[]
  ): Promise<void> {
    try {
      const requestBody: CreateSettingRequest = {
        settingName: name,
        settingValue: filters
      };
      if (shared !== undefined) requestBody.shared = shared;
      if (sharedAccess !== undefined) requestBody.sharedAccess = sharedAccess;
      if (tenantId !== undefined) requestBody.tenantId = tenantId;
      if (tenantIds !== undefined) requestBody.tenantIds = tenantIds;

      const response = await fetch(`${getBackendUrl()}/api/user-settings/pages/${pageId}/components/${componentId}/filters`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify(requestBody),
        credentials: 'include'
      });

      const result = await this.handleApiResponse(response);
      if (!result.success) {
        throw new Error(result.error || 'Failed to save filter set');
      }

      this.clearCacheByPrefix(`${pageId}_${componentId}_FILTER`);
    } catch (error) {
      console.error('Error saving filter set:', error);
      throw error;
    }
  }

  async updateFilterSet(
    pageId: number,
    componentId: string,
    settingName: string,
    filters: FilterTag[],
    isDefault?: boolean,
    shared?: boolean,
    sharedAccess?: 'VIEW' | 'WRITE',
    tenantId?: number,
    tenantIds?: number[]
  ): Promise<void> {
    try {
      const requestBody: UpdateSettingRequest = {
        settingValue: filters
      };
      if (isDefault !== undefined) {
        requestBody.isDefault = isDefault;
      }
      if (shared !== undefined) requestBody.shared = shared;
      if (sharedAccess !== undefined) requestBody.sharedAccess = sharedAccess;
      if (tenantId !== undefined) requestBody.tenantId = tenantId;
      if (tenantIds !== undefined) requestBody.tenantIds = tenantIds;

      const response = await fetch(
        `${getBackendUrl()}/api/user-settings/pages/${pageId}/components/${componentId}/filters/${encodeURIComponent(settingName)}`,
        {
          method: 'PUT',
          headers: getAuthHeaders(true),
          body: JSON.stringify(requestBody),
          credentials: 'include'
        }
      );

      const result = await this.handleApiResponse(response);
      if (!result.success) {
        throw new Error(result.error || 'Failed to update filter set');
      }

      this.clearCacheByPrefix(`${pageId}_${componentId}_FILTER`);
    } catch (error) {
      console.error('Error updating filter set:', error);
      throw error;
    }
  }

  async deleteFilterSet(pageId: number, componentId: string, settingName: string): Promise<void> {
    try {
      const response = await fetch(
        `${getBackendUrl()}/api/user-settings/pages/${pageId}/components/${componentId}/filters/${encodeURIComponent(settingName)}`,
        {
          method: 'DELETE',
          headers: getAuthHeaders(false),
          credentials: 'include'
        }
      );

      const result = await this.handleApiResponse(response);
      if (!result.success) {
        throw new Error(result.error || 'Failed to delete filter set');
      }

      this.clearCacheByPrefix(`${pageId}_${componentId}_FILTER`);
    } catch (error) {
      console.error('Error deleting filter set:', error);
      throw error;
    }
  }

  // Table/Layout Settings
  /** Table settings in flight - the prefetch and the tile share one request. */
  private tableInFlight = new Map<string, Promise<TableSetting[]>>();

  async getTableSettings(pageId: number, componentId: string): Promise<TableSetting[]> {
    const cacheKey = this.getCacheKey(pageId, componentId, 'TABLE');
    const cached = this.getCache(cacheKey);
    if (cached) {
      return cached;
    }
    const running = this.tableInFlight.get(cacheKey);
    if (running) return running;
    const run = this.fetchTableSettings(pageId, componentId, cacheKey).finally(() => this.tableInFlight.delete(cacheKey));
    this.tableInFlight.set(cacheKey, run);
    return run;
  }

  private async fetchTableSettings(pageId: number, componentId: string, cacheKey: string): Promise<TableSetting[]> {
    try {
      const response = await fetch(`${getBackendUrl()}/api/user-settings/pages/${pageId}/components/${componentId}/table`, {
        credentials: 'include',
        headers: getAuthHeaders(false)
      });

      const result = await this.handleApiResponse<UserSetting[]>(response);
      if (!result.success || !result.data) {
        return [];
      }

      const tableSettings: TableSetting[] = result.data.map(setting => ({
        settingName: setting.settingName,
        settings: JSON.parse(setting.settingValue || '{}'),
        isDefault: setting.isDefault,
        createdAt: setting.createdAt,
        updatedAt: setting.updatedAt
      }));

      this.setCache(cacheKey, tableSettings);
      return tableSettings;
    } catch (error) {
      console.error('Error fetching table settings:', error);
      throw error;
    }
  }

  async saveTableSetting(pageId: number, componentId: string, name: string, settings: any, isDefault = false): Promise<void> {
    try {
      const requestBody: CreateSettingRequest = {
        settingName: name,
        settingValue: settings
      };

      const response = await fetch(`${getBackendUrl()}/api/user-settings/pages/${pageId}/components/${componentId}/table`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify(requestBody),
        credentials: 'include'
      });

      const result = await this.handleApiResponse(response);
      if (!result.success) {
        throw new Error(result.error || 'Failed to save table setting');
      }

      this.clearCacheByPrefix(`${pageId}_${componentId}_TABLE`);
    } catch (error) {
      console.error('Error saving table setting:', error);
      throw error;
    }
  }

  /** Existing private FILTER + TABLE records; two requests, never claimed atomic. */
  async savePrivateView(pageId: number, componentId: string, name: string, filters: FilterTag[], settings: any): Promise<void> {
    if (!Number.isSafeInteger(pageId) || pageId <= 0 || !componentId || !name.trim() || name.length > 80)
      throw new Error('A published page, component and private view name are required.');
    const scope = this.getCacheKey(pageId, componentId, 'VIEW', name);
    await this.saveFilterSet(pageId, componentId, name, filters, false, false);
    this.requireCurrentScope(scope);
    await this.saveTableSetting(pageId, componentId, name, settings, false);
    this.requireCurrentScope(scope);
  }

  // Generic Settings
  async getSettings(pageId: number, componentId: string, settingType: SettingType): Promise<UserSetting[]> {
    const cacheKey = this.getCacheKey(pageId, componentId, settingType);
    const cached = this.getCache(cacheKey);
    if (cached) {
      return cached;
    }

    try {
      const response = await fetch(`${getBackendUrl()}/api/user-settings/pages/${pageId}/components/${componentId}/${settingType.toLowerCase()}`, {
        credentials: 'include',
        headers: getAuthHeaders(false)
      });

      const result = await this.handleApiResponse<UserSetting[]>(response);
      if (!result.success || !result.data) {
        return [];
      }

      this.setCache(cacheKey, result.data);
      return result.data;
    } catch (error) {
      console.error(`Error fetching ${settingType} settings:`, error);
      throw error;
    }
  }

  async saveSetting(pageId: number, componentId: string, settingType: SettingType, name: string, value: any, isDefault = false): Promise<void> {
    try {
      const requestBody: CreateSettingRequest = {
        settingName: name,
        settingValue: value
      };

      const response = await fetch(`${getBackendUrl()}/api/user-settings/pages/${pageId}/components/${componentId}/${settingType.toLowerCase()}`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify(requestBody),
        credentials: 'include'
      });

      const result = await this.handleApiResponse(response);
      if (!result.success) {
        throw new Error(result.error || `Failed to save ${settingType} setting`);
      }

      this.clearCacheByPrefix(`${pageId}_${componentId}_${settingType}`);
    } catch (error) {
      console.error(`Error saving ${settingType} setting:`, error);
      throw error;
    }
  }

  // Default Management
  async setAsDefault(pageId: number, componentId: string, settingType: SettingType, settingName: string): Promise<void> {
    try {
      const response = await fetch(
        `${getBackendUrl()}/api/user-settings/pages/${pageId}/components/${componentId}/${settingType.toLowerCase()}/${encodeURIComponent(settingName)}/set-default`,
        {
          method: 'POST',
          headers: getAuthHeaders(false),
          credentials: 'include'
        }
      );

      const result = await this.handleApiResponse(response);
      if (!result.success) {
        throw new Error(result.error || 'Failed to set as default');
      }

      this.clearCacheByPrefix(`${pageId}_${componentId}_${settingType}`);
    } catch (error) {
      console.error('Error setting as default:', error);
      throw error;
    }
  }

  async getDefaultSetting(pageId: number, componentId: string, settingType: SettingType): Promise<UserSetting | null> {
    try {
      const response = await fetch(`${getBackendUrl()}/api/user-settings/pages/${pageId}/components/${componentId}/${settingType.toLowerCase()}/default`, {
        credentials: 'include',
        headers: getAuthHeaders(false)
      });

      const result = await this.handleApiResponse<UserSetting>(response);
      return result.success && result.data ? result.data : null;
    } catch (error) {
      console.error('Error fetching default setting:', error);
      return null;
    }
  }

  // Bulk Operations
  async getAllSettings(pageId: number, componentId: string): Promise<UserSetting[]> {
    const cacheKey = this.getCacheKey(pageId, componentId, 'ALL');
    const cached = this.getCache(cacheKey);
    if (cached) {
      return cached;
    }

    try {
      const response = await fetch(`${getBackendUrl()}/api/user-settings/pages/${pageId}/components/${componentId}/all`, {
        credentials: 'include',
        headers: getAuthHeaders(false)
      });

      const result = await this.handleApiResponse<UserSetting[]>(response);
      if (!result.success || !result.data) {
        return [];
      }

      this.setCache(cacheKey, result.data);
      return result.data;
    } catch (error) {
      console.error('Error fetching all settings:', error);
      throw error;
    }
  }

  // Cache Management
  clearCache(): void {
    this.scope += 1;
    this.revisions.clear();
    this.cache.clear();
    this.inFlight.clear();
    this.tableInFlight.clear();
  }

  clearCacheForComponent(pageId: number, componentId: string): void {
    this.clearCacheByPrefix(`${pageId}_${componentId}`);
  }
}

export const userSettingsService = new UserSettingsService();
export default userSettingsService;
