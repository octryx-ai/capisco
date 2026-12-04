import { useSyncExternalStore } from 'react';
import { getAppBuilderStore } from '../store/storeRegistry';
import {
  chartCrossValues, filterValues, mergeReceive, pointIntent, receiveSettings, searchWith, widgetsOf, withoutCrossFilters
} from './model';
import type { CfValue, CrossFilter, PointIntent, QueryLike, ReceiveSettings } from './model';

/**
 * The open page's cross-filters at run time, mirrored into window.appBuilderPageFilters, the URL (?cf.customer=...) and
 * the 'appbuilder-filters-changed' event. 'appbuilder-crossfilter-changed' tells the strip, markers and charts.
 */
export const CROSS_FILTER_EVENT = 'appbuilder-crossfilter-changed';

let current: CrossFilter[] = [];
const listeners = new Set<() => void>();

export const getCrossFilters = (): CrossFilter[] => current;

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

const notify = () => {
  listeners.forEach(l => l());
  if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent(CROSS_FILTER_EVENT, { detail: current }));
};

/** The page setting: cross-filtering is on for this page. */
export const pageCrossFilterOn = (): boolean => getAppBuilderStore()?.getState().settings?.crossFilter === 'on';

/** The click of a widget with the page setting applied (model.pointIntent). */
export const effectivePointClick = (props: Record<string, unknown> = {}): PointIntent => pointIntent(props, pageCrossFilterOn());

/**
 * Sets the cross-filters: page filter values, URL (unless url: false), events. silent: no 'appbuilder-filters-changed'
 * (nothing has run yet, e.g. while the page restores its URL before the first queries).
 */
export const setCrossFilters = (next: CrossFilter[], options: { url?: boolean; silent?: boolean } = {}): void => {
  current = next;
  if (typeof window !== 'undefined') {
    const w = window as any;
    w.appBuilderPageFilters = { ...withoutCrossFilters(w.appBuilderPageFilters || {}), ...filterValues(next) };
    if (options.url !== false) {
      try {
        const url = new URL(window.location.href);
        const search = searchWith(url.search, next);
        if (search !== url.search) {
          url.search = search;
          // like a page parameter: no navigation, no new history step, the page does not remount
          window.history.replaceState(window.history.state, '', url);
        }
      } catch { /* the in-memory filters still apply */ }
    }
  }
  notify();
  if (!options.silent && typeof document !== 'undefined') {
    document.dispatchEvent(new CustomEvent('appbuilder-filters-changed', { detail: { ...((window as any).appBuilderPageFilters || {}) } }));
  }
};

/** Forgets the cross-filters of a page that is left (no URL change, no query run). */
export const resetCrossFilters = (): void => {
  if (!current.length) return;
  current = [];
  if (typeof window !== 'undefined') {
    const w = window as any;
    w.appBuilderPageFilters = withoutCrossFilters(w.appBuilderPageFilters || {});
  }
  notify();
};

export const useCrossFilters = (): CrossFilter[] => useSyncExternalStore(subscribe, getCrossFilters, getCrossFilters);

/** How the widgets showing a query want to receive (merged, model.mergeReceive). */
export const receiveFor = (queryName: string, containers?: unknown): ReceiveSettings => {
  const all = containers ?? getAppBuilderStore()?.getState().containers;
  return mergeReceive(widgetsOf(all).filter(w => w.properties?.queryName === queryName).map(w => receiveSettings(w.properties)));
};

/** The cross-filter values a chart query sends with its page values (empty unless the page has cross-filtering on). */
export const chartCrossFilterValues = (def: QueryLike): Record<string, CfValue> => {
  if (!current.length || !pageCrossFilterOn() || def.kind !== 'chart' || def.chart?.crossFilter !== true) return {};
  return chartCrossValues(def, current, receiveFor(def.name));
};
