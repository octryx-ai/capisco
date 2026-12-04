import { getCurrentUserRoles, getCurrentUserGroups, isVisibleForRoles, isVisibleForGroups } from '../../../utils/textResolve';

export const parseFieldList = (value: unknown): string[] | null => {
  if (value === undefined || value === null || value === '') return null;
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed.filter(v => typeof v === 'string') : [];
  } catch {
    return [];
  }
};
/** Display order/hidden never remove an explicitly configured filter. No query is added. */
export const resolveFilterFields = ({
  columns,
  columnConfigs = {},
  filters = [],
  filterableFields,
  roles = getCurrentUserRoles(),
  groups = getCurrentUserGroups()
}: {
  columns: string[];
  columnConfigs?: Record<string, any>;
  filters?: Array<{ column: string }>;
  filterableFields?: unknown;
  roles?: string[];
  groups?: string[];
}): string[] => {
  const explicit = new Set(filters.map(f => f.column));
  const allow = parseFieldList(filterableFields);
  // Configured fields remain usable before the first data load (mandatory filters).
  const available = [...new Set([...columns, ...Object.keys(columnConfigs), ...explicit])];
  return available.filter(field => {
    const config = columnConfigs[field] || {};
    if (!isVisibleForRoles(config.visibleRoles, roles) || !isVisibleForGroups(config.visibleGroups, groups)) return false;
    if (config.allowFilter === false || config.allowFilter === 'false' || config.filterable === false) return false;
    if (allow !== null) return allow.includes(field);
    return explicit.has(field) || config.allowFilter === true || config.allowFilter === 'true' || config.hidden !== true;
  });
};
