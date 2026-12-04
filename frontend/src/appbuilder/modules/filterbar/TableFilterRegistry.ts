/** A presentation registry only. Filter state, SQL and saved views stay in the table. */
export interface TableFilterTarget {
  element: HTMLElement;
  visibleFilterCount: number;
}
export interface TableFilterSnapshot {
  target: TableFilterTarget | null;
  hostCount: number;
  tableCount: number;
}
interface Entry {
  hosts: Map<symbol, TableFilterTarget>;
  tables: Set<symbol>;
  listeners: Set<() => void>;
  snapshot: TableFilterSnapshot;
}
const EMPTY: TableFilterSnapshot = Object.freeze({target: null, hostCount: 0, tableCount: 0});
const entries = new Map<string, Entry>();

export function tableFilterScope(pageId: number | null, tableId: string): string | null {
  return Number.isSafeInteger(pageId) && Number(pageId) > 0 && tableId.trim()
    ? JSON.stringify([pageId, tableId.trim()]) : null;
}
export function visibleTableFilterCount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.min(24, Math.floor(parsed)) : 6;
}
function entryFor(key: string): Entry {
  let entry = entries.get(key);
  if (!entry) {
    entry = {hosts: new Map(), tables: new Set(), listeners: new Set(), snapshot: EMPTY};
    entries.set(key, entry);
  }
  return entry;
}
function discardEmpty(key: string, entry: Entry) {
  if (!entry.hosts.size && !entry.tables.size && !entry.listeners.size) entries.delete(key);
}
function publish(key: string, entry: Entry) {
  // Only one physical destination wins. Duplicate hosts receive a visible explanation.
  const target = entry.hosts.values().next().value || null;
  const previous = entry.snapshot;
  if (previous.target !== target || previous.hostCount !== entry.hosts.size || previous.tableCount !== entry.tables.size) {
    entry.snapshot = {target, hostCount: entry.hosts.size, tableCount: entry.tables.size};
    [...entry.listeners].forEach(notify => notify());
  }
  discardEmpty(key, entry);
}
export function getTableFilterSnapshot(key: string | null): TableFilterSnapshot {
  return key ? entries.get(key)?.snapshot || EMPTY : EMPTY;
}
export function subscribeTableFilters(key: string | null, notify: () => void): () => void {
  if (!key) return () => {};
  const entry = entryFor(key);
  entry.listeners.add(notify);
  return () => {entry.listeners.delete(notify); discardEmpty(key, entry);};
}
export function registerTableFilterHost(key: string | null, target: TableFilterTarget): () => void {
  if (!key) return () => {};
  const entry = entryFor(key), owner = Symbol();
  entry.hosts.set(owner, target);
  publish(key, entry);
  return () => {entry.hosts.delete(owner); publish(key, entry);};
}
export function registerTableFilterSource(key: string | null): () => void {
  if (!key) return () => {};
  const entry = entryFor(key), owner = Symbol();
  entry.tables.add(owner);
  publish(key, entry);
  return () => {entry.tables.delete(owner); publish(key, entry);};
}
