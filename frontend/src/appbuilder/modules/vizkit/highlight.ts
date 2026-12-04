import { useMemo } from 'react';
import { useCrossFilters } from '../../crossfilter/state';
import { sameValue, xFieldOf } from '../../crossfilter/model';
import type { CrossFilter, QueryLike } from '../../crossfilter/model';
import { getAppBuilderStore } from '../../store/storeRegistry';

/**
 * The value a widget of this family set as a page cross-filter, shown on the widget itself the way the
 * chart widget does it: the chosen marks stay full, every other mark is muted (crossfilter/model.ts - the
 * source widget is never filtered by its own value, it highlights it instead). A mark is described exactly
 * as its click emits it (emitPoint: x + groups, optionally the plotted row): the filters of this widget
 * were made from such a point (model.pointFilters), so the same point matches them again.
 */
export const MUTED_OPACITY = 0.28;

export interface CrossHighlight {
  /** this widget has set at least one cross-filter */
  active: boolean;
  /** one of them is on the widget's x field (a time series marks the chosen x, not only its series) */
  xFiltered: boolean;
  /** the mark with this point is one of the chosen values (always true when nothing is chosen) */
  isChosen: (x: unknown, groups?: Record<string, unknown> | null, row?: Record<string, unknown> | null) => boolean;
  /** opacity factor for the mark: 1 when chosen or nothing is chosen, MUTED_OPACITY otherwise */
  opacity: (x: unknown, groups?: Record<string, unknown> | null, row?: Record<string, unknown> | null) => number;
}

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/;

/** A local date-time text in one comparable shape (yyyy-MM-ddTHH:mm:ss), null when it is none. */
const localKey = (v: unknown): string | null => {
  const m = LOCAL.exec(v === undefined || v === null ? '' : String(v).trim());
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4] || '00'}:${m[5] || '00'}:${m[6] || '00'}` : null;
};

/** One filter against the mark's value of that field. */
export const filterMatches = (f: Pick<CrossFilter, 'value' | 'range'>, value: unknown): boolean => {
  if (sameValue(value, f.value)) return true;
  if (f.range) {
    const k = localKey(value);
    const from = localKey(f.range.from);
    const to = localKey(f.range.to);
    return !!k && !!from && !!to && k >= from && k < to;
  }
  return false;
};

/** Pure: the highlight of one widget from the page's cross-filters (exported for tests). */
export const crossHighlight = (filters: CrossFilter[], componentId: string, xField: string | null): CrossHighlight => {
  const own = filters.filter(f => f.sourceId === componentId);
  const isChosen: CrossHighlight['isChosen'] = (x, groups, row) => {
    if (!own.length) return true;
    const values: Record<string, unknown> = { ...(row || {}), ...(groups || {}) };
    if (xField && x !== undefined && x !== null && x !== '') values[xField] = x;
    return own.every(f => !(f.field in values) || filterMatches(f, values[f.field]));
  };
  return {
    active: own.length > 0,
    xFiltered: !!xField && own.some(f => f.field === xField),
    isChosen,
    opacity: (x, groups, row) => (isChosen(x, groups, row) ? 1 : MUTED_OPACITY)
  };
};

/**
 * The highlight of a widget at run time: re-renders when the page's cross-filters change. The x field is the one the
 * click names (model.xFieldOf: the chart query's x column, else the widget's x prop).
 */
export const useCrossHighlight = (componentId: string, props: Record<string, unknown> = {}): CrossHighlight => {
  const filters = useCrossFilters();
  const queryName = typeof props.queryName === 'string' ? props.queryName : '';
  const xProps = ['xField', 'dateField', 'countryField', 'timeField', 'labelField', 'sourceField', 'levelFields']
    .map(k => String(props[k] ?? '')).join('|');
  return useMemo(() => {
    const own = filters.filter(f => f.sourceId === componentId);
    if (!own.length) return crossHighlight([], componentId, null);
    let def: QueryLike | null = null;
    try {
      def = queryName ? ((getAppBuilderStore()?.getState() as any)?.pageQueries?.[queryName] ?? null) : null;
    } catch { def = null; }
    return crossHighlight(own, componentId, xFieldOf(props, def));
  }, [filters, componentId, queryName, xProps]);
};
