import { toNumber } from '../../viz';

/**
 * Order of one heatmap axis: 'auto' sorts numeric or number-led values naturally and keeps the query's order otherwise,
 * 'natural' always sorts naturally ("2 x" before "10 x"), 'query' keeps the query's order. A sort key (xSortField /
 * ySortField, the smallest value per category) takes precedence; categories without a key follow in the mode's order.
 */
export type CategoryOrder = 'auto' | 'natural' | 'query';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const natural = (a: string, b: string) => collator.compare(a, b);
const LEADING_NUMBER = /^\s*[-+]?\d/;

const byMode = (list: string[], mode: string | undefined): string[] => {
  if (mode === 'query') return list;
  if (mode === 'natural') return [...list].sort(natural);
  if (list.length > 0 && list.every((v) => toNumber(v) !== null)) {
    return [...list].sort((a, b) => (toNumber(a) as number) - (toNumber(b) as number));
  }
  if (list.length > 0 && list.every((v) => LEADING_NUMBER.test(v))) return [...list].sort(natural);
  return list;
};

export const orderCategories = (list: string[], mode?: string, sortKeys?: Map<string, number>): string[] => {
  const ordered = byMode(list, mode);
  if (!sortKeys || sortKeys.size === 0) return ordered;
  const keyed = ordered.filter((c) => sortKeys.has(c));
  const rest = ordered.filter((c) => !sortKeys.has(c));
  // Array.prototype.sort is stable: equal keys keep the mode's order
  keyed.sort((a, b) => (sortKeys.get(a) as number) - (sortKeys.get(b) as number));
  return [...keyed, ...rest];
};

/** Remember the smallest numeric sort key per category (no field or no number: nothing). */
export const noteSortKey = (keys: Map<string, number>, category: string, raw: unknown) => {
  const n = toNumber(raw);
  if (n === null) return;
  const prev = keys.get(category);
  if (prev === undefined || n < prev) keys.set(category, n);
};
