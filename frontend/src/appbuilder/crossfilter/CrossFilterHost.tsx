import React, { useEffect, useLayoutEffect } from 'react';
import { useAppBuilderStore } from '../store';
import { CHART_POINT_EVENT } from '../modules/chart/pointClick';
import { fromSearch, pointFilters, replaceFromSource, rowFilters, sourceFor, toggle, widgetsOf } from './model';
import type { CrossFilter, PointLike } from './model';
import { getCrossFilters, pageCrossFilterOn, resetCrossFilters, setCrossFilters } from './state';

/**
 * Drill stays one gesture away from a cross-filter click: Alt (Option) + click on a mark shows the rows behind it
 * instead of filtering. The modifier is read from the click that is being dispatched right now (the point event is
 * sent synchronously inside that click), so no widget has to pass it along.
 */
/** utils/selection FILTERS_RESET - spelled out so that tests mocking that module keep the host working */
const FILTERS_RESET = 'appbuilder-filters-reset';

let lastClick = { alt: false, at: 0 };
const remember = (event: MouseEvent | KeyboardEvent) => {
  lastClick = { alt: !!event.altKey, at: typeof performance !== 'undefined' ? performance.now() : Date.now() };
};
export const drillModifier = (): boolean =>
  lastClick.alt && (typeof performance !== 'undefined' ? performance.now() : Date.now()) - lastClick.at < 800;

const findWidget = (containers: unknown, id: string) => widgetsOf(containers).find(w => w.id === id);

/**
 * Turns chart-point clicks (intent 'crossfilter'; with Alt they go to the drill) and 'row-selected' of field-emitting
 * widgets into page cross-filters, and forgets them when the page is left. On mount it restores filters carried in the
 * URL (?cf.customer=shop-alpha), so a shared view opens filtered.
 */
export const CrossFilterHost: React.FC = () => {
  const on = useAppBuilderStore(s => s.settings?.crossFilter === 'on');
  const hasWidgets = useAppBuilderStore(s => Array.isArray(s.containers) && s.containers.length > 0);

  // Restore from the URL before the first queries run (layout effect: before the page's startup runs).
  useLayoutEffect(() => {
    if (!on || !hasWidgets || typeof window === 'undefined' || getCrossFilters().length) return;
    const state = useAppBuilderStore.getState();
    const widgets = widgetsOf(state.containers);
    const restored: CrossFilter[] = fromSearch(window.location.search).map(f => {
      const source = sourceFor(f.field, widgets, state.pageQueries as any);
      return { field: f.field, value: f.value, range: f.range, sourceId: source?.sourceId ?? null, sourceQuery: source?.sourceQuery ?? null };
    });
    if (restored.length) setCrossFilters(restored, { url: false });
  }, [on, hasWidgets]);

  // Switched off (editor) or page left: the filters go. The URL is left alone - on a page change it is already the
  // next page's URL, and that one may carry cross-filters of its own.
  useEffect(() => {
    if (!on) return undefined;
    return () => resetCrossFilters();
  }, [on]);

  useEffect(() => {
    const onPoint = (event: Event) => {
      const detail = (event as CustomEvent).detail as (PointLike & { intent?: string }) | undefined;
      if (!detail || detail.intent !== 'crossfilter') return;
      if (drillModifier()) {
        // the same point, as a drill (ChartDrillHost) - the event goes out once more with that intent
        document.dispatchEvent(new CustomEvent(CHART_POINT_EVENT, { detail: { ...detail, intent: 'drill' } }));
        return;
      }
      if (!pageCrossFilterOn()) return;
      const state = useAppBuilderStore.getState();
      const widget = findWidget(state.containers, detail.componentId);
      const def = detail.queryName ? (state.pageQueries as any)?.[detail.queryName] : undefined;
      const incoming = pointFilters(detail, widget?.properties || {}, def);
      if (!incoming.length) return;
      setCrossFilters(toggle(getCrossFilters(), incoming));
    };
    const onRow = (event: Event) => {
      if (!pageCrossFilterOn()) return;
      const { data, componentId } = ((event as CustomEvent).detail || {}) as { data?: Record<string, unknown> | null; componentId?: string | null };
      if (!componentId) return;
      const widget = findWidget(useAppBuilderStore.getState().containers, String(componentId));
      if (!widget) return;
      const incoming = rowFilters(data ?? null, widget.properties, widget.id);
      if (incoming === null) return;
      const next = replaceFromSource(getCrossFilters(), widget.id, incoming);
      if (JSON.stringify(next) !== JSON.stringify(getCrossFilters())) setCrossFilters(next);
    };
    const onReset = () => resetCrossFilters();
    document.addEventListener('click', remember, true);
    document.addEventListener('keydown', remember, true);
    document.addEventListener(CHART_POINT_EVENT, onPoint);
    document.addEventListener('row-selected', onRow);
    document.addEventListener(FILTERS_RESET, onReset);
    return () => {
      document.removeEventListener('click', remember, true);
      document.removeEventListener('keydown', remember, true);
      document.removeEventListener(CHART_POINT_EVENT, onPoint);
      document.removeEventListener('row-selected', onRow);
      document.removeEventListener(FILTERS_RESET, onReset);
    };
  }, []);

  return null;
};

export default CrossFilterHost;
