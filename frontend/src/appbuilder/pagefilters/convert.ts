import { liveIntervalOf } from '../store/slices/pageQuerySlice';
import type { HeaderFilter, HeaderLive, HeaderTime, PageFiltersDef } from './model';
import { mustChoose, specText, staticOptions, tokenOfSpec } from './model';

/**
 * "Move into the page header": the page's filter bars become the page-level definition without changing anything a
 * query reads, since every filter keeps its name and published values. A range select becomes the header time range
 * only when its values match the header's formats exactly; anything else moves over as the same select or text filter,
 * and tile-owned filters stay on their tiles.
 */

interface Node { id?: string; type?: string; properties?: Record<string, any>; components?: Node[]; children?: Node[] }

const parseList = (raw: unknown): any[] => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; }
};

/** A filter bar that sets page values for the whole page (not a table filter, not a list search). */
export const isPageBar = (node: Node | null | undefined): boolean =>
  !!node && node.type === 'filterbar' && node.properties?.displayMode !== 'table' && node.properties?.displayMode !== 'search';

const barsIn = (nodes: Node[] | undefined, out: Node[]): Node[] => {
  for (const n of nodes || []) {
    if (isPageBar(n)) out.push(n);
    barsIn(n.components, out);
    barsIn(n.children, out);
  }
  return out;
};

export const pageBarsOf = (containers: unknown): Node[] =>
  (Array.isArray(containers) ? containers : []).flatMap((c: Node) => barsIn(c?.components, []));

const valuesOf = (f: any): string[] => staticOptions(f).map(o => o.value);

/** The time range a select stands for, or null when the header would publish different values for it. */
export const asTime = (f: any): HeaderTime | null => {
  if (f?.type !== 'select' || f.optionsSource || f.optionsQuery || !mustChoose(f)) return null;
  const values = valuesOf(f);
  if (values.length < 2) return null;
  let format: 'short' | 'spec';
  let tokens: string[];
  if (values.every(v => /^\d{1,5}[mhd]$/.test(v))) {
    format = 'short';
    tokens = values;
  } else {
    const read = values.map(tokenOfSpec);
    // only when the header writes back exactly the same text
    if (read.some((t, i) => !t || specText(t) !== values[i])) return null;
    format = 'spec';
    tokens = read as string[];
  }
  const index = values.indexOf(String(f.defaultValue ?? ''));
  const time: HeaderTime = { name: f.name, format, ranges: tokens, custom: false, defaultValue: index >= 0 ? tokens[index] : tokens[0] };
  if (f.label) time.label = f.label;
  return time;
};

/** The live update a select stands for, or null. */
export const asLive = (f: any, refreshFromNames: Set<string>): HeaderLive | null => {
  if (f?.type !== 'select' || f.optionsSource || f.optionsQuery || !mustChoose(f)) return null;
  if (!refreshFromNames.has(f.name) && !/live|refresh/i.test(f.name)) return null;
  const values = valuesOf(f);
  if (values.length < 2 || !values.every(v => v === 'off' || liveIntervalOf(v) !== null)) return null;
  const live: HeaderLive = { name: f.name, options: values, defaultValue: values.includes(f.defaultValue) ? f.defaultValue : values[0] };
  if (f.label) live.label = f.label;
  return live;
};

const without = (nodes: Node[] | undefined, ids: Set<string>): Node[] | undefined => {
  if (!Array.isArray(nodes)) return nodes;
  return nodes.filter(n => !ids.has(String(n?.id))).map(n => {
    const next: Node = { ...n };
    if (Array.isArray(n.components)) next.components = without(n.components, ids);
    if (Array.isArray(n.children)) next.children = without(n.children, ids);
    return next;
  });
};

export interface Conversion {
  def: PageFiltersDef;
  containers: any[];
  /** ids of the filter bars that left the layout */
  moved: string[];
}

/**
 * The conversion of a page, or null when it has no page filter bar. `existing` is a definition the page already has:
 * its entries win, the bars' other filters are added after them.
 */
export const convertFilterBars = (containers: unknown, queries: unknown, existing?: PageFiltersDef | null): Conversion | null => {
  const bars = pageBarsOf(containers);
  if (!bars.length) return null;
  const refreshFrom = new Set((Array.isArray(queries) ? queries : Object.values((queries as object) || {}))
    .map((q: any) => (typeof q?.refreshFrom === 'string' ? q.refreshFrom.trim() : '')).filter(Boolean));

  const seen = new Set<string>([
    ...(existing?.filters || []).map(f => f.name),
    ...(existing?.time ? [existing.time.name] : []),
    ...(existing?.live ? [existing.live.name] : [])
  ]);
  let time = existing?.time ?? null;
  let live = existing?.live ?? null;
  const filters: HeaderFilter[] = [...(existing?.filters || [])];
  for (const bar of bars) {
    for (const f of parseList(bar.properties?.filters)) {
      const name = typeof f?.name === 'string' ? f.name.trim() : '';
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const asRange = !time ? asTime({ ...f, name }) : null;
      if (asRange) { time = asRange; continue; }
      const asInterval = !live ? asLive({ ...f, name }, refreshFrom) : null;
      if (asInterval) { live = asInterval; continue; }
      // the bar shows a text field for an entry without type - so does the header
      filters.push({ ...f, name, type: f.type || 'text' });
    }
  }

  const def: PageFiltersDef = { ...(existing || {}) };
  if (time) def.time = time;
  if (live) def.live = live;
  def.filters = filters;

  const ids = new Set(bars.map(b => String(b.id)));
  const containersOut = (containers as any[])
    .map(c => ({ ...c, components: without(c.components, ids) }))
    // a block that held nothing but the bar goes with it
    .filter((c, i) => !(Array.isArray((containers as any[])[i].components) && (containers as any[])[i].components.length > 0 && c.components.length === 0));
  return { def, containers: containersOut, moved: [...ids] };
};
