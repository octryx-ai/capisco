/**
 * Named page queries: defined ONCE on the page and consumed by any number of widgets via their name; results land in queryStates.
 * Dedupe, abort (last call wins), a short cache and trigger-driven reruns are handled here.
 */

import { translate } from '../../utils/translate';
import { hasUnresolvedVars } from '../../utils/textResolve';
import type { AppBuilderStateCreator } from '../types';
import type { QueryState } from './globalStateSlice';
import type { PageQueryDef, QueryTrigger } from './pageQuery/pageQueryDef';
import { activeRequestCount, parallelLimitOf } from './pageQuery/queryConcurrency';
import { createDerivedQuerySync } from './pageQuery/derivedQuerySync';
import { inputDebounceOf, inputDependenciesOf, inputsBelowMinimum } from './pageQuery/inputTriggers';
import { sendPageQuery } from './pageQuery/pageQueryRequest';
import { abandonQuery, cache, clearInputTimer, controllers, inFlight, inFlightSql, inputTimers } from './pageQuery/queryRequestRegistry';
import { createQuerySnapshots } from './pageQuery/querySnapshots';
import { statementOf } from './pageQuery/queryStatement';
import { missingProviderInput } from './pageQuery/providerRequiredInput';
import { templateOf, triggersOf } from './pageQuery/queryTriggers';

export type { QueryTrigger, QueryKind, PageQueryDef } from './pageQuery/pageQueryDef';
export { deriveTriggers, triggersOf, templateOf } from './pageQuery/queryTriggers';
export {
  MIN_REFRESH_INTERVAL_MS,
  MIN_FAST_REFRESH_INTERVAL_MS,
  fastRefreshIntervalOf,
  fastRefreshHolds,
  refreshIntervalOf,
  liveIntervalOf
} from './pageQuery/refreshIntervals';
export { resolveProviderParams, statementOf, buildStatement } from './pageQuery/queryStatement';
export { extractErrorDetail, formatQueryError } from './pageQuery/queryErrorMessages';
export { deriveQueryState } from './pageQuery/derivedQueryState';

export interface PageQuerySlice {
  pageQueries: Record<string, PageQueryDef>;
  /** Runtime only; the editor never starts queries just because a widget mounts. */
  pageQueryAutoRunEnabled: boolean;
  setPageQueryAutoRunEnabled: (enabled: boolean) => void;
  canAutomaticallyRunPageQuery: (name: string) => boolean;
  setPageQueries: (defs: PageQueryDef[]) => void;
  runPageQuery: (name: string, options?: { force?: boolean; reuseSnapshot?: boolean }) => Promise<any[]>;
  runQueriesOnLoad: () => Promise<void>;
  /** Rerun every query that listens to this trigger */
  invalidateByTrigger: (trigger: QueryTrigger) => void;
  invalidateByInput: (names: string[]) => void;
  resetPageQueries: () => void;
}

const DEFAULT_TTL = 1500;

export const createPageQuerySlice: AppBuilderStateCreator<PageQuerySlice> = (set, get) => {
  const activatedQueries = new Set<string>();
  const { rootOf, cachedSql, hasCachedSnapshot, contextScopeSignature } = createQuerySnapshots(get);
  const { syncDerived, forgetDerived, clearDerived } = createDerivedQuerySync(get, rootOf);
  const publish = (name: string, state: QueryState) => {
    get().setQueryState?.(name, state);
    syncDerived();
  };
  return {
    pageQueries: {},
    pageQueryAutoRunEnabled: false,
    setPageQueryAutoRunEnabled: enabled => set({ pageQueryAutoRunEnabled: enabled }, false, 'appbuilder/pageQuery/autoRun'),
    canAutomaticallyRunPageQuery: name => get().pageQueries[name]?.loadOnFirstUse !== true || activatedQueries.has(name),

    setPageQueries: defs => {
      const map: Record<string, PageQueryDef> = {};
      (defs || []).forEach(d => {
        if (!d || !d.name) return;
        // Take over verbatim: defaults for runOnLoad and dependsOn apply while reading, so they never end up in the saved document.
        map[d.name] = { ...d };
      });
      for (const name of new Set([...Object.keys(get().pageQueries), ...Object.keys(map), ...controllers.keys()])) {
        if (JSON.stringify(get().pageQueries[name]) !== JSON.stringify(map[name])) {
          abandonQuery(name);
          forgetDerived(name);
          activatedQueries.delete(name);
          get().deleteQueryState?.(name);
        }
      }
      set(
        state => {
          state.pageQueries = map;
        },
        false,
        'appbuilder/pageQuery/setDefs'
      );
      syncDerived();
    },

    runPageQuery: async (name, options) => {
      clearInputTimer(name);
      const startedAt = performance.now();
      const def = get().pageQueries[name];
      if (!def) {
        abandonQuery(name);
        console.warn(`[PageQuery] Unknown query "${name}"`);
        return [];
      }
      // Explicit runs, context dependencies and first-use consumers all activate the same named read.
      // Hidden, never-used queries stay out of automatic work.
      activatedQueries.add(name);

      if (def.derive) {
        try {
          const root = rootOf(name);
          const source = get().pageQueries[root];
          const sql = cachedSql(source, new Set([root]));
          // A late widget consumes this page's current source snapshot even after the SQL TTL expires.
          // Only explicit refresh or changed parameters rerun it.
          const reusable = !options?.force && sql !== null && hasCachedSnapshot(root) && cache.get(root)?.sql === sql;
          if (!reusable) await get().runPageQuery(root, options);
          syncDerived();
          return get().getQueryState?.(name)?.data || [];
        } catch (error) {
          publish(name, { data: [], isLoading: false, error: (error as Error).message, lastRun: null, phase: 'error' });
          return [];
        }
      }

      if (def.autoRunOnInput === true && Number(def.inputMinChars) > 0) {
        if (inputsBelowMinimum(def, inputDependenciesOf(def))) {
          abandonQuery(name);
          publish(name, { data: [], lastRun: null, isLoading: false, error: null, phase: 'complete', truncated: false });
          return [];
        }
      }

      let contextRow: Record<string, unknown> | undefined;
      if (def.contextQuery) {
        // Reject missing sources and cycles before starting any request.
        const seen = new Set<string>([name]);
        let next: string | undefined = def.contextQuery;
        while (next) {
          const source = get().pageQueries[next];
          if (seen.has(next) || !source) {
            abandonQuery(name);
            publish(name, { data: [], isLoading: false, error: translate('pageQuery.invalidContext', 'Missing or cyclic context query.'), lastRun: null });
            return [];
          }
          seen.add(next);
          next = source.contextQuery || source.derive?.from;
        }
        const scopeSignature = contextScopeSignature(name);
        const stableContext = !options?.force && hasCachedSnapshot(def.contextQuery);
        if (!stableContext) {
          abandonQuery(name);
          publish(name, { data: [], isLoading: true, error: null, lastRun: null });
        }
        // A late tab must not invalidate a complete current context just because its SQL TTL elapsed.
        // The recursive snapshot check validates scope, dependency chain, uniqueness, errors and truncation.
        if (!stableContext) await get().runPageQuery(def.contextQuery, options);
        // Navigation/reconfiguration while waiting must never publish the old source.
        if (get().pageQueries[name] !== def || contextScopeSignature(name) !== scopeSignature) return [];
        const source = get().getQueryState?.(def.contextQuery);
        if (!source || source.isLoading || source.error || source.truncated || source.data?.length !== 1) {
          publish(name, {
            data: [],
            isLoading: false,
            error:
              source?.error ||
              (source?.truncated || (source?.data?.length || 0) > 1 ? translate('recordSource.ambiguousRecord', 'Ambiguous source record.') : null),
            lastRun: null
          });
          return [];
        }
        contextRow = source.data[0];
      }

      // A freshly created query has no SQL yet and must NOT run (the backend would answer with a 500).
      // Not an error state: it is an empty draft.
      const isProvider = def.kind === 'provider';
      const isChart = def.kind === 'chart';
      const drafted = isProvider
        ? String(def.providerId || '').trim() !== ''
        : isChart
          ? Array.isArray(def.chart?.metrics) && def.chart!.metrics.length > 0
          : String(def.sql || '').trim() !== '';
      if (!drafted) {
        abandonQuery(name);
        publish(name, { data: [], isLoading: false, error: null, lastRun: null });
        return [];
      }

      // Without a data source there is nothing to run - say so plainly instead of producing an HTTP error.
      if (!isProvider && (def.datasetId === undefined || def.datasetId === null || String(def.datasetId).trim() === '')) {
        abandonQuery(name);
        publish(name, {
          data: [],
          isLoading: false,
          error: translate('editor.queryNoDataset', 'Query "{{name}}": no dataset selected.', { name }),
          lastRun: null
        });
        return [];
      }

      const selectedRow = contextRow ?? (window as any).capiscoSelectedRow;
      const waits = hasUnresolvedVars(templateOf(def), selectedRow);
      // A provider whose required parameter is still empty says so; the catalogue is only asked for a query that would be sent.
      if (isProvider && (!waits || Array.isArray(def.requiredParams))) {
        const needsInput = await missingProviderInput(def, selectedRow);
        if (get().pageQueries[name] !== def) return [];
        if (needsInput.length > 0) {
          abandonQuery(name);
          publish(name, { data: [], isLoading: false, error: null, lastRun: null, phase: 'complete', needsInput });
          return [];
        }
      }

      // Placeholders without a value: do NOT send, or "WHERE ID = ${id}" reaches the database as a syntax error.
      // Nothing selected yet is a state, not an error: show empty and wait.
      if (waits) {
        abandonQuery(name);
        publish(name, { data: [], isLoading: false, error: null, lastRun: null });
        return [];
      }

      // Resolve placeholders against the current selection/filters/parameters.
      // Invalid Cypher settings are a configuration error and belong on the query as a message, not in the console.
      let sql: string;
      try {
        sql = statementOf(def, selectedRow);
      } catch (error: any) {
        publish(name, {
          data: [],
          isLoading: false,
          error: translate('pageQuery.queryFailed', 'Query "{{name}}": {{reason}}', { name, reason: error instanceof Error ? error.message : String(error) }),
          lastRun: null
        });
        return [];
      }

      const current = get().getQueryState?.(name);
      if (
        !options?.force &&
        options?.reuseSnapshot &&
        def.reuseOnSameSqlFilters &&
        !inFlight.has(name) &&
        cache.get(name)?.sql === sql &&
        current?.lastRun &&
        !current.isLoading &&
        !current.error &&
        !current.truncated
      ) {
        syncDerived();
        return Array.isArray(current.data) ? current.data : [];
      }

      // Cache: do not fetch identical SQL again within the TTL
      const ttl = def.cacheTtlMs ?? DEFAULT_TTL;
      const cached = cache.get(name);
      const now = Date.now();
      if (!options?.force && !options?.reuseSnapshot && cached && cached.sql === sql && now - cached.at < ttl) {
        const existing = get().getQueryState?.(name);
        return Array.isArray(existing?.data) ? existing!.data : [];
      }

      // Dedupe: even a FORCED run (refresh, StrictMode double start) joins an identical request in flight, since aborting would not stop the database.
      // A forced run with DIFFERENT SQL still aborts and replaces the running one; there the last call wins.
      const pending = inFlight.get(name);
      if (pending && inFlightSql.get(name) === sql) {
        return pending;
      }

      // Abort the previous run - the last call wins
      controllers.get(name)?.abort();
      const controller = new AbortController();
      controllers.set(name, controller);

      const parallelLimit = parallelLimitOf(get().settings);
      publish(name, {
        data: get().getQueryState?.(name)?.data ?? [],
        isLoading: true,
        error: null,
        lastRun: get().getQueryState?.(name)?.lastRun ?? null,
        phase: activeRequestCount() < parallelLimit ? 'running' : 'queued',
        // a reloading chart keeps its column description (labels, formats) until the new answer is there
        ...(isChart && get().getQueryState?.(name)?.chart ? { chart: get().getQueryState?.(name)?.chart } : {})
      });

      const request = sendPageQuery({ name, def, sql, selectedRow, controller, parallelLimit, startedAt, get, publish });

      inFlightSql.set(name, sql);
      inFlight.set(name, request);
      return request;
    },

    runQueriesOnLoad: async () => {
      const defs = Object.values(get().pageQueries)
        .sort((a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0))
        .filter(d => d.runOnLoad !== false && d.loadOnFirstUse !== true);
      // Background queries wait until the others have answered: started together they take the connections the visible
      // tiles wait for (a pool of 8 per data source; a large page started 15 at once).
      await Promise.all(defs.filter(d => d.background !== true).map(d => get().runPageQuery(d.name, { force: true })));
      await Promise.all(defs.filter(d => d.background === true && get().pageQueries[d.name] === d).map(d => get().runPageQuery(d.name, { force: true })));
    },

    invalidateByTrigger: trigger => {
      const defs = Object.values(get().pageQueries);
      defs
        .filter(d => !d.derive && triggersOf(d).includes(trigger) && get().canAutomaticallyRunPageQuery(d.name))
        .forEach(d => {
          void get().runPageQuery(d.name, trigger === 'filters' && d.reuseOnSameSqlFilters ? { reuseSnapshot: true } : { force: true });
        });
      if (trigger === 'filters') syncDerived();
    },

    invalidateByInput: names => {
      const changed = new Set(names.filter(name => typeof name === 'string' && name));
      for (const def of Object.values(get().pageQueries)) {
        if (def.derive || def.autoRunOnInput !== true || !triggersOf(def).includes('params') || !get().canAutomaticallyRunPageQuery(def.name)) continue;
        const dependencies = inputDependenciesOf(def);
        if (!dependencies.some(name => changed.has(name))) continue;
        abandonQuery(def.name);
        const previous = get().getQueryState?.(def.name);
        if (inputsBelowMinimum(def, dependencies)) {
          publish(def.name, { data: [], lastRun: null, isLoading: false, error: null, phase: 'complete', truncated: false });
          continue;
        }
        // Old choices become unavailable immediately, before the debounce ends.
        publish(def.name, { ...(previous || { data: [], lastRun: null }), isLoading: true, error: null, phase: 'queued' });
        const delay = inputDebounceOf(def);
        inputTimers.set(
          def.name,
          setTimeout(() => {
            inputTimers.delete(def.name);
            if (get().pageQueries[def.name] === def) void get().runPageQuery(def.name, { force: true });
          }, delay)
        );
      }
    },

    resetPageQueries: () => {
      const ownedNames = new Set([...Object.keys(get().pageQueries), ...controllers.keys(), ...inputTimers.keys()]);
      inputTimers.forEach(timer => clearTimeout(timer));
      inputTimers.clear();
      clearDerived();
      activatedQueries.clear();
      controllers.forEach(c => c.abort());
      controllers.clear();
      inFlight.clear();
      inFlightSql.clear();
      cache.clear();
      set(
        state => {
          state.pageQueries = {};
          state.pageQueryAutoRunEnabled = false;
          if (state.queryStates) for (const name of ownedNames) delete state.queryStates[name];
        },
        false,
        'appbuilder/pageQuery/reset'
      );
    }
  };
};
