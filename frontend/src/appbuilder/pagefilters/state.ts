import { useSyncExternalStore } from 'react';
import type { HeaderState, PageFiltersDef } from './model';
import { publishedValues } from './model';
import { searchWithState } from './url';

/**
 * The header's values at run time, mirrored into window.appBuilderPageFilters, the address and the
 * 'appbuilder-filters-changed' event. The header only replaces keys it published itself, leaving cross-filters and
 * remaining filter bars untouched.
 */
interface Current { def: PageFiltersDef | null; state: HeaderState; owned: string[] }

let current: Current = { def: null, state: { values: {} }, owned: [] };
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const notify = () => listeners.forEach(l => l());

export const getHeaderState = (): HeaderState => current.state;
export const getHeaderDef = (): PageFiltersDef | null => current.def;

/** A widget asks the header for a change (a chart zoomed into a range); the header applies it like the viewer's pick. */
export const HEADER_SET = 'appbuilder-header-set';
export const requestHeaderChange = (patch: Partial<HeaderState>): void => {
  if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent(HEADER_SET, { detail: patch }));
};

/** The values the header publishes right now (the filter bar keeps them when it writes its own). */
export const headerValues = (): Record<string, string> => {
  const w = typeof window === 'undefined' ? {} : ((window as any).appBuilderPageFilters || {});
  return Object.fromEntries(current.owned.filter(k => k in w).map(k => [k, w[k]]));
};

/** The values without the header's own keys (what a filter bar compares with its defaults). */
export const withoutHeader = (values: Record<string, unknown>): Record<string, unknown> => {
  const out = { ...values };
  current.owned.forEach(k => { delete out[k]; });
  return out;
};

export interface PublishOptions {
  /** write the address (default false: only an explicit change of the viewer writes it) */
  url?: boolean;
  /** no 'appbuilder-filters-changed' (values settle before the page's first queries, a silent clock tick) */
  silent?: boolean;
  now?: number;
}

export const publishHeader = (def: PageFiltersDef, state: HeaderState, options: PublishOptions = {}): void => {
  const values = publishedValues(def, state, options.now);
  if (typeof window !== 'undefined') {
    const w = window as any;
    const rest = { ...(w.appBuilderPageFilters || {}) };
    current.owned.forEach(k => { delete rest[k]; });
    w.appBuilderPageFilters = { ...rest, ...values };
    if (options.url) {
      try {
        const url = new URL(window.location.href);
        const search = searchWithState(url.search, def, state);
        if (search !== url.search) {
          url.search = search;
          window.history.replaceState(window.history.state, '', url);
        }
      } catch { /* the in-memory values still apply */ }
    }
  }
  current = { def, state, owned: Object.keys(values) };
  notify();
  if (!options.silent && typeof document !== 'undefined') {
    document.dispatchEvent(new CustomEvent('appbuilder-filters-changed', { detail: { ...((window as any).appBuilderPageFilters || {}) } }));
  }
};

/** The page is left or the header removed: its values go (silently - nothing reruns for a page that is gone). */
export const resetHeader = (): void => {
  if (typeof window !== 'undefined' && current.owned.length) {
    const w = window as any;
    const rest = { ...(w.appBuilderPageFilters || {}) };
    current.owned.forEach(k => { delete rest[k]; });
    w.appBuilderPageFilters = rest;
  }
  current = { def: null, state: { values: {} }, owned: [] };
  notify();
};

export const useHeaderState = (): HeaderState => useSyncExternalStore(subscribe, getHeaderState, getHeaderState);
export const useHeaderDef = (): PageFiltersDef | null => useSyncExternalStore(subscribe, getHeaderDef, getHeaderDef);
