import type { ColDef } from 'ag-grid-community';
import type { ColumnConfig } from './types';
import { getCurrentUserRoles, isVisibleForRoles } from '../../../utils/textResolve';

export type ColumnAudience = 'default' | 'optional' | 'internal';
export const columnAudience = (config?: Partial<ColumnConfig>): ColumnAudience => {
  if (config?.audience === 'default' || config?.audience === 'optional' || config?.audience === 'internal') return config.audience;
  return config?.hidden === true ? 'internal' : 'default';
};
const configured = (configs: Record<string, ColumnConfig>, id: string) => Object.prototype.hasOwnProperty.call(configs, id);
export const columnIsInternal = (id: string, configs: Record<string, ColumnConfig>, roles = getCurrentUserRoles()): boolean =>
  configured(configs, id) &&
  (columnAudience(configs[id]) === 'internal' ||
    !isVisibleForRoles(
      typeof configs[id].visibleRoles === 'string' ? configs[id].visibleRoles : configs[id].visibleRoles == null ? undefined : '__invalid_role__',
      roles
    ));

/** A newly delivered field is data/context, not a new administrator grant. */
export const selectableColumnIds = (defs: ColDef[], configs: Record<string, ColumnConfig>, roles = getCurrentUserRoles()): string[] =>
  defs.map(def => def.colId || def.field || '').filter(id => !!id && !id.startsWith('__') && configured(configs, id) && !columnIsInternal(id, configs, roles));

/** A new optional field is hidden until a view explicitly includes it. */
export function columnHiddenForView(
  id: string,
  configs: Record<string, ColumnConfig>,
  settings?: any,
  roles = getCurrentUserRoles(),
  legacyHidden = false
): boolean {
  if (columnIsInternal(id, configs, roles)) return true;
  if (!configured(configs, id)) return legacyHidden || (Array.isArray(settings?.hiddenColumns) && settings.hiddenColumns.includes(id));
  if (!Array.isArray(settings?.hiddenColumns)) return columnAudience(configs[id]) !== 'default';
  if (columnAudience(configs[id]) === 'optional' && !(Array.isArray(settings?.columnOrder) && settings.columnOrder.includes(id))) return true;
  return settings.hiddenColumns.includes(id);
}

/** Private preferences never widen the published column presentation contract. */
export function constrainColumnSettings(settings: any, defs: ColDef[], configs: Record<string, ColumnConfig>, roles = getCurrentUserRoles()) {
  const candidates = new Set(selectableColumnIds(defs, configs, roles));
  const ids = defs.map(def => def.colId || def.field || '').filter(Boolean);
  const order = [
    ...new Set<string>((Array.isArray(settings?.columnOrder) ? settings.columnOrder : []).filter((id: unknown) => typeof id === 'string' && candidates.has(id)))
  ];
  const permittedMap = (raw: unknown) =>
    Object.fromEntries(
      Object.entries(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}).filter(
        ([id, value]) => candidates.has(id) && typeof value === 'number' && Number.isFinite(value) && value >= 24 && value <= 4000
      )
    );
  return {
    columnOrder: [
      ...ids.filter(id => id.startsWith('__')),
      ...order,
      ...ids.filter(id => candidates.has(id) && !order.includes(id)),
      ...ids.filter(id => !candidates.has(id) && !id.startsWith('__'))
    ],
    hiddenColumns: ids.filter(id => columnHiddenForView(id, configs, settings, roles, defs.find(def => (def.colId || def.field) === id)?.hide === true)),
    columnWidths: permittedMap(settings?.columnWidths),
    pinnedColumns: {
      left: (Array.isArray(settings?.pinnedColumns?.left) ? settings.pinnedColumns.left : []).filter((id: string) => candidates.has(id)),
      right: (Array.isArray(settings?.pinnedColumns?.right) ? settings.pinnedColumns.right : []).filter((id: string) => candidates.has(id))
    },
    sortConfig: (Array.isArray(settings?.sortConfig) ? settings.sortConfig : []).filter(
      (sort: any) => candidates.has(sort?.colId) && ['asc', 'desc'].includes(sort?.sort)
    )
  };
}

/** The chooser and grid share one policy-normalized visibility baseline. */
export function columnChooserState(settings: any, defs: ColDef[], configs: Record<string, ColumnConfig>, roles = getCurrentUserRoles()) {
  const safe = constrainColumnSettings(settings, defs, configs, roles);
  const candidates = new Set(selectableColumnIds(defs, configs, roles));
  const order = safe.columnOrder.filter(id => candidates.has(id));
  return { order, visibility: Object.fromEntries(order.map(id => [id, !safe.hiddenColumns.includes(id)])) };
}

/** AG Grid state restoration also clears flex for explicit personal widths. */
export function columnLayoutState(settings: any, defs: ColDef[], configs: Record<string, ColumnConfig>, roles = getCurrentUserRoles()) {
  const safe = constrainColumnSettings(settings, defs, configs, roles);
  const candidates = new Set(selectableColumnIds(defs, configs, roles));
  return safe.columnOrder.map(colId => {
    const def = defs.find(d => (d.colId || d.field) === colId);
    const sort = safe.sortConfig.find((s: any) => s.colId === colId);
    const editable = candidates.has(colId);
    return {
      colId,
      hide: safe.hiddenColumns.includes(colId),
      ...(editable
        ? {
            pinned: safe.pinnedColumns.left.includes(colId) ? ('left' as const) : safe.pinnedColumns.right.includes(colId) ? ('right' as const) : null,
            sort: sort?.sort || null,
            sortIndex: sort?.sortIndex ?? null,
            ...(safe.columnWidths[colId] != null ? { width: safe.columnWidths[colId], flex: null } : {})
          }
        : { pinned: def?.pinned || null, sort: null, sortIndex: null })
    };
  });
}

/** Default is reserved because older persisted settings resolve it by name. */
export function privateViewNameAvailable(name: string, existing: Array<{ id?: string; name?: string }>) {
  const normalized = name.trim().toLocaleLowerCase('en');
  return (
    !!normalized &&
    normalized !== 'default' &&
    !existing.some(view =>
      [view.id, view.name].some(
        value =>
          String(value || '')
            .trim()
            .toLocaleLowerCase('en') === normalized
      )
    )
  );
}

/** List and bulk actions must target exactly the same permitted search result. */
export function matchingChooserColumns(
  order: string[],
  defs: ColDef[],
  allowedIds: string[],
  term: string,
  visibility: Record<string, boolean>,
  mode: 'all' | 'visible' | 'hidden'
) {
  const permitted = new Set(allowedIds);
  const labels = new Map(defs.map(def => [def.colId || def.field, String(def.headerName || '')]));
  const search = term.trim().toLocaleLowerCase();
  return order.filter(id => {
    if (!permitted.has(id) || id.startsWith('__')) return false;
    if (search && !id.toLocaleLowerCase().includes(search) && !labels.get(id)?.toLocaleLowerCase().includes(search)) return false;
    const visible = visibility[id] !== false;
    return mode === 'all' || (mode === 'visible' ? visible : !visible);
  });
}

/** CSV presentation follows the same grants; all never broadens legacy context. */
export function exportableColumnIds(
  ids: string[],
  defs: ColDef[],
  configs: Record<string, ColumnConfig>,
  displayedIds: string[],
  roles = getCurrentUserRoles()
) {
  const permitted = new Set(selectableColumnIds(defs, configs, roles));
  const displayed = new Set(displayedIds);
  return ids.filter(id => {
    if (!id || id.startsWith('__') || configs[id]?.exportable === false) return false;
    if (Object.prototype.hasOwnProperty.call(configs, id)) return permitted.has(id);
    return displayed.has(id) && defs.some(def => (def.colId || def.field) === id && def.hide !== true);
  });
}
