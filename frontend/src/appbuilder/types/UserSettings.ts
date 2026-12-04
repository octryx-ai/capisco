export interface UserSetting {
  id: number;
  userId: string;
  pageId: number;
  componentId: string;
  settingType: string;
  settingName: string;
  settingValue: any;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FilterSet {
  settingName: string;
  filters: FilterTag[];
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  shared?: boolean;
  ownerUserId?: string;
  sharedAccess?: 'VIEW' | 'WRITE';
  sharedTenants?: number[];
}

export interface FilterTab {
  id: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
  filters: FilterTag[];
  shared?: boolean;
  sharedAccess?: 'VIEW' | 'WRITE';
  ownerUserId?: string;
  sharedTenants?: number[];
}

export interface FilterTag {
  column: string;
  value: any;
  operator: string;
  filterType: string;
  source: 'system' | 'ag-grid';
  label?: string;
}

export interface TableSetting {
  settingName: string;
  settings: TableLayoutConfig;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TableLayoutConfig {
  columnOrder?: string[];
  columnWidths?: Record<string, number>;
  hiddenColumns?: string[];
  sortConfig?: Array<{colId: string; sort: 'asc' | 'desc'}>;
  pinnedColumns?: {left?: string[]; right?: string[]};
}

export interface DefaultFilterConfig {
  column: string;
  expression: string;
  operator: string;
  enabled: boolean;
}

export interface CreateSettingRequest {
  settingName: string;
  settingValue: any;
  shared?: boolean;
  sharedAccess?: 'VIEW' | 'WRITE';
  tenantId?: number;
  tenantIds?: number[];
}

export interface UpdateSettingRequest {
  settingValue?: any;
  isDefault?: boolean;
  shared?: boolean;
  tenantId?: number;
  sharedAccess?: 'VIEW' | 'WRITE';
  tenantIds?: number[];
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export type SettingType = 'FILTER' | 'TABLE' | 'LAYOUT' | 'COLUMN';
