/**
 * Bridge between page events and the query layer: usePageDataBridge registers the page queries, runs runOnLoad ones,
 * mirrors row selections into componentStates and reruns queries on selection, filter, data, interval and live-update
 * triggers. usePageQuery gives widgets data, loading state, error and a manual run, while the existing window variables
 * stay as mirrors.
 */

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo } from 'react';
import i18next from 'i18next';
import { useAppBuilderStore } from '../store';
import { fastRefreshHolds, fastRefreshIntervalOf, liveIntervalOf, refreshIntervalOf } from '../store/slices/pageQuerySlice';
import type { PageQueryDef } from '../store/slices/pageQuerySlice';
import type { QueryState } from '../store/slices/globalStateSlice';

/**
 * Query states that replace the store's for the widgets below - the chart builder's live preview renders the real
 * widget on the preview answer without registering a page query (nothing of it can end up in the saved layout).
 */
export const PageQueryOverrideContext = createContext<Record<string, QueryState> | null>(null);

/** How many mounted widgets show each named query (live update reruns only what someone sees). */
const mountedConsumers = new Map<string, number>();
export const hasMountedConsumer = (name: string): boolean => (mountedConsumers.get(name) || 0) > 0;

export const usePageDataBridge = (
  queries: PageQueryDef[] | undefined,
  enabled = true,
  /**
   * Start queries automatically on registration. Set to false in the builder:
   * there the definitions change on every keystroke in the SQL field, and an
   * automatic run would send a query for every character.
   */
  autoRun = true
) => {
  const setPageQueries = useAppBuilderStore((s) => s.setPageQueries);
  const runQueriesOnLoad = useAppBuilderStore((s) => s.runQueriesOnLoad);
  const resetPageQueries = useAppBuilderStore((s) => s.resetPageQueries);
  const invalidateByTrigger = useAppBuilderStore((s) => s.invalidateByTrigger);
  const setComponentState = useAppBuilderStore((s) => s.setComponentState);

  useLayoutEffect(() => {
    useAppBuilderStore.getState().setPageQueryAutoRunEnabled(enabled && autoRun);
    return () => useAppBuilderStore.getState().setPageQueryAutoRunEnabled(false);
  }, [enabled, autoRun]);

  // Take over the query definitions and perform the startup runs.
  // queries === undefined means this caller does NOT manage the definitions
  // (e.g. the builder, where they are loaded from the layout and maintained in
  // the query editor) - then only enable the event mirroring below.
  useLayoutEffect(() => {
    if (!enabled || queries === undefined) return;
    const defs = Array.isArray(queries) ? queries : [];
    setPageQueries(defs);
    useAppBuilderStore.getState().setPageQueryAutoRunEnabled(enabled && autoRun);
    // A document navigation does not unmount React reliably. Abort owned
    // reads at pagehide before the browser rejects them as network failures.
    const onPageHide = () => resetPageQueries();
    const onPageShow = (event:PageTransitionEvent) => {
      if (!event.persisted) return;
      setPageQueries(defs);
      useAppBuilderStore.getState().setPageQueryAutoRunEnabled(enabled && autoRun);
      if (autoRun) void runQueriesOnLoad();
    };
    window.addEventListener('pagehide',onPageHide);
    window.addEventListener('pageshow',onPageShow);
    return () => {
      window.removeEventListener('pagehide',onPageHide);
      window.removeEventListener('pageshow',onPageShow);
      resetPageQueries();
    };
     
  }, [enabled, autoRun, queries === undefined, JSON.stringify(queries || [])]);

  // Child filter defaults settle before SQL starts; definitions are already
  // registered before paint so consumers remain in their loading state.
  useEffect(() => {
    if (enabled && autoRun && queries !== undefined && queries.length > 0) {
      void runQueriesOnLoad();
    }
  }, [enabled, autoRun, queries === undefined, JSON.stringify(queries || [])]);

  // Queries that return texts in the viewer's language (${user.language}, ${t:key}) run
  // again when the language changes; all others keep their result.
  useEffect(() => {
    if (!enabled || !autoRun || queries === undefined) return;
    const names = (Array.isArray(queries) ? queries : [])
      .filter((def) => def?.name && /\$\{(user\.language|t:)/.test(String(def?.sql || '')))
      .map((def) => def.name as string);
    if (names.length === 0) return;
    const onLanguage = () => {
      const state = useAppBuilderStore.getState();
      for (const name of names) {
        // A lazy query nobody has opened yet stays lazy.
        if (!state.queryStates?.[name]?.lastRun && !state.queryStates?.[name]?.isLoading) continue;
        void state.runPageQuery(name, { force: true });
      }
    };
    i18next.on('languageChanged', onLanguage);
    return () => { i18next.off('languageChanged', onLanguage); };
  }, [enabled, autoRun, queries === undefined, JSON.stringify(queries || [])]);

  // Automatic refresh: only where the page runs its queries itself (viewer),
  // never in the builder. A hidden tab skips its ticks and catches up once on
  // return instead of polling a source nobody is looking at.
  useEffect(() => {
    if (!enabled || !autoRun || queries === undefined) return;
    const refreshing = (Array.isArray(queries) ? queries : [])
      .map((def) => ({ name: def?.name, interval: def ? refreshIntervalOf(def) : null }))
      .filter((entry): entry is { name: string; interval: number } => !!entry.name && entry.interval !== null);
    // fast refresh: ticks every fastRefreshIntervalMs, reruns only while the condition holds on the current first row
    const fast = (Array.isArray(queries) ? queries : [])
      .map((def) => ({ def, interval: def ? fastRefreshIntervalOf(def) : null }))
      .filter((entry): entry is { def: any; interval: number } => !!entry.def?.name && entry.interval !== null);
    if (refreshing.length === 0 && fast.length === 0) return;
    const missed = new Set<string>();
    const rerun = (name: string) => {
      const state = useAppBuilderStore.getState();
      if (!state.canAutomaticallyRunPageQuery(name)) return;
      if (state.queryStates?.[name]?.isLoading) return;
      void state.runPageQuery(name, { force: true });
    };
    const timers = refreshing.map(({ name, interval }) => setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') { missed.add(name); return; }
      rerun(name);
    }, interval)).concat(fast.map(({ def, interval }) => setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const rows = useAppBuilderStore.getState().queryStates?.[def.name]?.data as any[] | undefined;
      if (fastRefreshHolds(def, rows)) rerun(def.name);
    }, interval)));
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      for (const name of missed) rerun(name);
      missed.clear();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      timers.forEach(clearInterval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, autoRun, queries === undefined, JSON.stringify(queries || [])]);

  // Live update: the viewer picks the interval in a page filter (refreshFrom). Rescheduled on every filter change;
  // a tick reruns only queries a mounted widget shows (a closed tab or section costs nothing), a hidden browser tab
  // skips its ticks and catches up once on return.
  useEffect(() => {
    if (!enabled || !autoRun || queries === undefined) return;
    const live = (Array.isArray(queries) ? queries : [])
      .filter((def): def is PageQueryDef & { refreshFrom: string } => !!def?.name && !!def.refreshFrom && !def.derive);
    if (live.length === 0) return;
    let timers: ReturnType<typeof setInterval>[] = [];
    let missed = false;
    const due = () => {
      const filters = (window as any).appBuilderPageFilters || {};
      return live.map((def) => ({ name: def.name, interval: liveIntervalOf(filters[def.refreshFrom]) }))
        .filter((entry): entry is { name: string; interval: number } => entry.interval !== null);
    };
    const rerun = (name: string) => {
      const state = useAppBuilderStore.getState();
      if (!hasMountedConsumer(name) || !state.canAutomaticallyRunPageQuery(name)) return;
      if (state.queryStates?.[name]?.isLoading) return;
      void state.runPageQuery(name, { force: true });
    };
    const schedule = () => {
      timers.forEach(clearInterval);
      const byInterval = new Map<number, string[]>();
      for (const { name, interval } of due()) byInterval.set(interval, [...(byInterval.get(interval) || []), name]);
      timers = [...byInterval.entries()].map(([interval, names]) => setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') { missed = true; return; }
        names.forEach(rerun);
      }, interval));
    };
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !missed) return;
      missed = false;
      due().forEach(({ name }) => rerun(name));
    };
    schedule();
    document.addEventListener('appbuilder-filters-changed', schedule);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      timers.forEach(clearInterval);
      document.removeEventListener('appbuilder-filters-changed', schedule);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, autoRun, queries === undefined, JSON.stringify(queries || [])]);

  // Selection -> componentStates + dependent queries
  useEffect(() => {
    if (!enabled) return;

    const onRowSelected = (event: Event) => {
      const detail = (event as CustomEvent)?.detail || {};
      const componentId = detail.componentId;
      if (componentId) {
        setComponentState(String(componentId), {
          selectedRow: detail.data ?? null,
          hasSelection: !!detail.data
        });
      }
      invalidateByTrigger('selection');
    };

    const onFiltersChanged = () => invalidateByTrigger('filters');
    const onDataChanged = () => invalidateByTrigger('data');
    const onInputChanged = (event:Event) => {
      if(!autoRun)return;
      const detail=(event as CustomEvent).detail || {};
      useAppBuilderStore.getState().invalidateByInput([detail.name,detail.componentId]);
    };

    document.addEventListener('row-selected', onRowSelected);
    document.addEventListener('appbuilder-filters-changed', onFiltersChanged);
    document.addEventListener('appbuilder-data-changed', onDataChanged);
    document.addEventListener('appbuilder-input-changed', onInputChanged);
    return () => {
      document.removeEventListener('row-selected', onRowSelected);
      document.removeEventListener('appbuilder-filters-changed', onFiltersChanged);
      document.removeEventListener('appbuilder-data-changed', onDataChanged);
      document.removeEventListener('appbuilder-input-changed', onInputChanged);
    };
     
  }, [enabled,autoRun]);
};

export interface PageQueryHandle {
  data: any[];
  row: any | null;
  loading: boolean;
  error: string | null;
  exists: boolean;
  run: (options?: { force?: boolean }) => Promise<any[]>;
  /**
   * The result is cut off at the load limit - `data` is then a subset.
   * Widgets have to show that instead of presenting the loaded count as
   * the result.
   */
  truncated: boolean;
  /** kind=chart only: what each answer column is (role, label, format), the resolved range, the server time. */
  chart?: QueryState['chart'];
  /** kind=provider: required parameters still empty; the query waits for them instead of running. */
  needsInput?: string[];
}

/**
 * Widget access to a named page query.
 * If no name is set (or the query is unknown), exists=false is returned - the
 * widget can then fall back to its own query.
 */
export const usePageQuery = (name?: string | null): PageQueryHandle => {
  const override = useContext(PageQueryOverrideContext);
  const overridden = name && override ? override[name] : undefined;
  const storeState = useAppBuilderStore((s) => (name ? s.queryStates[name] : undefined));
  const queryState = overridden ?? storeState;
  const known = useAppBuilderStore((s) => (name ? !!s.pageQueries[name] : false));
  const exists = overridden ? true : known;
  const definition = useAppBuilderStore((s) => name ? s.pageQueries[name] : undefined);
  const autoRunEnabled = useAppBuilderStore((s) => s.pageQueryAutoRunEnabled);
  const runPageQuery = useAppBuilderStore((s) => s.runPageQuery);

  useEffect(() => {
    if (!name) return;
    mountedConsumers.set(name, (mountedConsumers.get(name) || 0) + 1);
    return () => {
      const left = (mountedConsumers.get(name) || 1) - 1;
      if (left > 0) mountedConsumers.set(name, left); else mountedConsumers.delete(name);
    };
  }, [name]);

  useEffect(() => {
    if (name && autoRunEnabled && definition?.loadOnFirstUse === true) {
      // A newly visible tab consumes its current, scope-checked snapshot; the existing runner deduplicates siblings and
      // rechecks every context fence. All mounted filter-default effects settle first, as on page start-up.
      let mounted = true;
      queueMicrotask(() => {
        const state = useAppBuilderStore.getState();
        if (mounted && state.pageQueryAutoRunEnabled && state.pageQueries[name] === definition)
          void runPageQuery(name, definition.reuseOnSameSqlFilters ? {reuseSnapshot:true} : undefined);
      });
      return () => { mounted = false; };
    }
  }, [name, autoRunEnabled, definition, runPageQuery]);

  const run = useCallback(
    (options?: { force?: boolean }) => (name && !overridden ? runPageQuery(name, options) : Promise.resolve([])),
    [name, runPageQuery, overridden]
  );

  const data = useMemo(() => (Array.isArray(queryState?.data) ? queryState!.data : []), [queryState]);

  return {
    data,
    row: data.length > 0 ? data[0] : null,
    loading: exists && (!queryState || !!queryState.isLoading),
    error: (queryState?.error as string) || null,
    exists,
    run,
    truncated: queryState?.truncated === true,
    chart: queryState?.chart,
    needsInput: queryState?.needsInput
  };
};

/** Names of all queries defined on the page - for select fields in the properties panel. */
export const usePageQueryNames = (): string[] => {
  const pageQueries = useAppBuilderStore((s) => s.pageQueries);
  return useMemo(() => Object.keys(pageQueries || {}), [pageQueries]);
};
