import { parsePageFilters, timeBindingOf } from '../../pagefilters/model';

/**
 * The page filters a chart can be linked to: the page's own "time range & filters" (settings.pageFilters) first, then
 * every filter of every filter bar on the page. Walks containers, components and nested children/tabs alike.
 */
export interface PageFilterOption {
  name: string;
  label: string;
  type: string;
}

const parse = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return null; }
};

export const pageFilterOptions = (containers: unknown, settings?: Record<string, unknown> | null): PageFilterOption[] => {
  const found = new Map<string, PageFilterOption>();
  const header = parsePageFilters(settings);
  if (header?.time) {
    // the chart grammar value of the range ("last 24 hours"), whatever format the page's own queries read
    const name = timeBindingOf(header.time);
    found.set(name, { name, label: header.time.label || 't:pageFilters.time.label', type: 'timerange' });
  }
  for (const f of header?.filters || []) found.set(f.name, { name: f.name, label: String(f.label || f.name), type: String(f.type || 'select') });
  if (header?.live) found.set(header.live.name, { name: header.live.name, label: header.live.label || 't:pageFilters.live.label', type: 'live' });
  const seen = new Set<unknown>();
  const visit = (node: unknown, depth: number): void => {
    if (!node || typeof node !== 'object' || seen.has(node) || depth > 12) return;
    seen.add(node);
    if (Array.isArray(node)) { node.forEach(child => visit(child, depth + 1)); return; }
    const n = node as Record<string, any>;
    if (n.type === 'filterbar') {
      const list = parse(n.properties?.filters);
      if (Array.isArray(list)) {
        for (const f of list) {
          const name = typeof f?.name === 'string' ? f.name.trim() : '';
          if (name && !found.has(name)) found.set(name, { name, label: String(f.label || name), type: String(f.type || 'text') });
        }
      }
    }
    for (const key of ['containers', 'components', 'children', 'tabs', 'sections', 'items']) visit(n[key], depth + 1);
  };
  visit(containers, 0);
  return [...found.values()];
};
