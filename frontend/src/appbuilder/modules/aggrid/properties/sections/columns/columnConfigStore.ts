/**
 * The grid's column settings as stored: properties.columnConfigs (a JSON
 * object, field -> ColumnConfig) and properties.columnOrder (a JSON list).
 * Pure functions, so the editor's writes are the same as before and testable:
 * every change parses the stored text, changes one thing and serialises the
 * whole object again - other fields, other columns and the key order stay.
 */
import type { ColumnConfig } from '../../../shared/types';

export type ColumnConfigs = Record<string, ColumnConfig>;

export function readConfigs(raw: unknown): ColumnConfigs {
  try {
    if (raw) return JSON.parse(raw as string);
  } catch (e) {
    console.error('Error parsing column configs:', e);
  }
  return {};
}

/** Merge updates into one column (created as { field } when new). */
export function withColumnUpdate(raw: unknown, field: string, updates: Partial<ColumnConfig>): string {
  const configs = readConfigs(raw);
  const current = configs[field] || { field };
  return JSON.stringify({ ...configs, [field]: { ...current, ...updates } });
}

/** Hide/show several columns. A column that carries an audience moves with it (hidden = internal). */
export function withVisibility(raw: unknown, hiddenByColumn: Record<string, boolean>): string | null {
  const configs = readConfigs(raw);
  let changed = false;
  Object.entries(hiddenByColumn).forEach(([column, hidden]) => {
    const current = configs[column] || { field: column };
    if (current.hidden !== hidden) {
      configs[column] = { ...current, hidden, ...(current.audience ? { audience: hidden ? 'internal' : 'default' } : {}) };
      changed = true;
    }
  });
  return changed ? JSON.stringify(configs) : null;
}

/** Pin/unpin several columns; null when nothing changes. */
export function withSticky(raw: unknown, stickyByColumn: Record<string, boolean>): string | null {
  const configs = readConfigs(raw);
  let changed = false;
  Object.entries(stickyByColumn).forEach(([column, sticky]) => {
    const current = configs[column] || { field: column };
    if (current.sticky !== sticky) {
      configs[column] = { ...current, sticky };
      changed = true;
    }
  });
  return changed ? JSON.stringify(configs) : null;
}

export function withoutColumn(raw: unknown, field: string): string {
  const configs = readConfigs(raw);
  delete configs[field];
  return JSON.stringify(configs);
}

export function readOrder(raw: unknown): string[] {
  try {
    if (raw) return Array.isArray(raw) ? raw as string[] : JSON.parse(raw as string);
  } catch {
    // ignore
  }
  return [];
}

/** The columns in their saved order; columns the order does not know follow in delivery order. */
export function orderColumns(columns: string[], rawOrder: unknown): string[] {
  const base = columns || [];
  const saved = readOrder(rawOrder);
  if (!saved || saved.length === 0) return base;
  const present = new Set(base);
  const prioritized = saved.filter(column => present.has(column));
  const rest = base.filter(column => !prioritized.includes(column));
  return [...prioritized, ...rest];
}

/** Move source to target's place (drag & drop); null when either is unknown or both are the same. */
export function movedOrder(ordered: string[], source: string, target: string): string[] | null {
  if (!source || !target || source === target) return null;
  const from = ordered.indexOf(source), to = ordered.indexOf(target);
  if (from < 0 || to < 0) return null;
  const next = [...ordered];
  next.splice(from, 1);
  next.splice(to, 0, source);
  return next;
}
