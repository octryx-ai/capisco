import type { PageQueryDef } from '../../../store/slices/pageQuerySlice';

/**
 * Who uses a page query: tiles that read it by name or bind to it ({{queries.name}}) and queries that build on it
 * (contextQuery, derive.from). The query overview says this in plain words ("Header, 9 tiles"), and a tile entry
 * opens the widget editor.
 */

export interface TileRef {
  id: string;
  type: string;
  title: string;
  /** the container the tile sits in directly (top-level containers only; nested tiles carry '') */
  containerId: string;
}

export interface QueryUsage {
  /** tiles reading the query's rows (queryName) */
  readers: TileRef[];
  /** tiles and texts naming it in a binding */
  bindings: TileRef[];
  /** queries that build on it */
  queries: string[];
}

const titleOf = (c: Record<string, any>): string => {
  const content = typeof c.content === 'string' ? c.content.trim() : '';
  if (content && content.length <= 80 && !/[\n<]/.test(content)) return content;
  const label = typeof c.properties?.label === 'string' ? c.properties.label.trim() : '';
  return label && label.length <= 80 ? label : '';
};

const mentions = (value: unknown, needle: RegExp, depth = 0): boolean => {
  if (depth > 8 || value === null || value === undefined) return false;
  if (typeof value === 'string') return needle.test(value);
  if (Array.isArray(value)) return value.some(v => mentions(v, needle, depth + 1));
  if (typeof value === 'object') return Object.values(value as Record<string, unknown>).some(v => mentions(v, needle, depth + 1));
  return false;
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every widget of the page, with the top-level container it sits in. Tabs / children nest deeper. */
export const pageTiles = (containers: unknown): Array<{ node: Record<string, any>; containerId: string }> => {
  const out: Array<{ node: Record<string, any>; containerId: string }> = [];
  const seen = new Set<unknown>();
  const visit = (node: unknown, containerId: string, depth: number): void => {
    if (!node || typeof node !== 'object' || seen.has(node) || depth > 12) return;
    seen.add(node);
    if (Array.isArray(node)) { node.forEach(child => visit(child, containerId, depth + 1)); return; }
    const n = node as Record<string, any>;
    if (typeof n.type === 'string' && n.properties && typeof n.id === 'string') out.push({ node: n, containerId });
    for (const key of ['components', 'children', 'tabs', 'sections', 'items']) visit(n[key], containerId, depth + 1);
  };
  if (Array.isArray(containers)) {
    for (const c of containers as Array<Record<string, any>>) {
      if (!c || typeof c !== 'object') continue;
      for (const comp of (Array.isArray(c.components) ? c.components : [])) visit(comp, String(c.id ?? ''), 1);
    }
  }
  return out;
};

export const queryUsage = (name: string, containers: unknown, queries: Record<string, PageQueryDef>): QueryUsage => {
  const binding = new RegExp(`queries\\.${escape(name)}\\b`);
  const readers: TileRef[] = [];
  const bindings: TileRef[] = [];
  for (const { node, containerId } of pageTiles(containers)) {
    const ref: TileRef = { id: node.id, type: node.type, title: titleOf(node), containerId };
    if (String(node.properties?.queryName || '') === name) readers.push(ref);
    else if (mentions(node.content, binding) || mentions(node.properties, binding)) bindings.push(ref);
  }
  const dependents = Object.values(queries).filter(q => q.name !== name && (q.contextQuery === name || q.derive?.from === name)).map(q => q.name);
  return { readers, bindings, queries: dependents };
};
