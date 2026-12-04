import type { PageQueryDef } from '../../../store/slices/pageQuerySlice';
import { MIN_REFRESH_INTERVAL_MS } from '../../../store/slices/pageQuerySlice';

/**
 * The widget editor's "Advanced" loading settings (when, refresh, rows, timeout), using the same PageQueryDef keys as the page's query settings.
 * Only keys a person changed are written back, so applying unchanged tiles keeps the layout JSON byte for byte.
 */

export const LOADING_KEYS = ['runOnLoad', 'loadOnFirstUse', 'timeoutMs', 'limit', 'reuseOnSameSqlFilters', 'refreshFrom', 'refreshIntervalMs'] as const;
export type LoadingKey = typeof LOADING_KEYS[number];
export type Loading = Partial<Pick<PageQueryDef, LoadingKey>>;

export const loadingOf = (def?: Partial<PageQueryDef> | null): Loading => {
  const out: Loading = {};
  if (!def) return out;
  for (const key of LOADING_KEYS) if (def[key] !== undefined) (out as any)[key] = def[key];
  return out;
};

export type LoadWhen = 'open' | 'firstUse' | 'manual';

export const loadWhenOf = (l: Loading): LoadWhen => l.loadOnFirstUse === true ? 'firstUse' : l.runOnLoad === false ? 'manual' : 'open';

/** The keys of a loading moment, as the page's query settings write them. */
export const withLoadWhen = (l: Loading, when: LoadWhen): Loading => {
  const next: Loading = { ...l };
  delete next.runOnLoad;
  delete next.loadOnFirstUse;
  if (when === 'firstUse') { next.loadOnFirstUse = true; next.runOnLoad = false; }
  if (when === 'manual') next.runOnLoad = false;
  return next;
};

/** Fixed refresh intervals offered (ms); 0 = off. Another stored value is shown as it is. */
export const REFRESH_STEPS = [0, 30000, 60000, 300000, 900000];

export const clampRefresh = (ms: number): number | undefined =>
  Number.isFinite(ms) && ms > 0 ? Math.max(MIN_REFRESH_INTERVAL_MS, Math.round(ms)) : undefined;

/**
 * The definition with the loading keys a person changed (draft differs from where it started); every other key -
 * including ones the editor does not know - stays as it was.
 */
export const mergeLoading = <T extends Partial<PageQueryDef>>(def: T, start: Loading, draft: Loading): T => {
  const out: any = { ...def };
  for (const key of LOADING_KEYS) {
    if (draft[key] === start[key]) continue;
    if (draft[key] === undefined) delete out[key];
    else out[key] = draft[key];
  }
  return out as T;
};
