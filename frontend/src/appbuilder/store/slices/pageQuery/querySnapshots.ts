import { translate } from '../../../utils/translate';
import { hasUnresolvedVars } from '../../../utils/textResolve';
import type { AppBuilderStore } from '../../types';
import type { PageQueryDef } from './pageQueryDef';
import { cache, inFlight } from './queryRequestRegistry';
import { statementOf } from './queryStatement';
import { templateOf } from './queryTriggers';

/** Checks on loaded query snapshots and their dependency chains (derive.from, contextQuery). */
export const createQuerySnapshots = (get: () => AppBuilderStore) => {
  /** The non-derived query at the root of a derive chain; throws on cycles and missing sources. */
  const rootOf = (name: string): string => {
    const seen = new Set<string>();
    let current = name;
    while (true) {
      if (seen.has(current)) throw new Error(translate('pageQuery.derivedCycle', 'Cyclic query dependency: {{name}}', { name }));
      seen.add(current);
      const def = get().pageQueries[current];
      if (!def) throw new Error(translate('pageQuery.derivedMissing', 'Source query missing: {{name}}', { name: current }));
      if (!def.derive) return current;
      if (typeof def.derive.from !== 'string' || !def.derive.from.trim())
        throw new Error(translate('pageQuery.derivedMissing', 'Source query missing: {{name}}', { name: current }));
      current = def.derive.from;
    }
  };
  // A context-bound cache key uses the current unique, complete context row and verifies its chain against today's scope SQL.
  const cachedSql = (definition: PageQueryDef, trail: Set<string>): string | null => {
    let row = (window as any).capiscoSelectedRow;
    if (definition.contextQuery) {
      if (!hasCachedSnapshot(definition.contextQuery, trail)) return null;
      const state = get().getQueryState?.(definition.contextQuery);
      if (!Array.isArray(state?.data) || state.data.length !== 1 || !state.data[0] || typeof state.data[0] !== 'object' || Array.isArray(state.data[0]))
        return null;
      row = state.data[0];
    }
    if (hasUnresolvedVars(templateOf(definition), row)) return null;
    try {
      return statementOf(definition, row);
    } catch {
      return null;
    }
  };
  /** Is the loaded snapshot of this query complete and still the answer to today's statement? */
  const hasCachedSnapshot = (name: string, seen = new Set<string>()): boolean => {
    if (seen.has(name)) return false;
    const definition = get().pageQueries[name],
      state = get().getQueryState?.(name);
    if (!definition || !state?.lastRun || state.isLoading || state.error || state.truncated || inFlight.has(name) || !Array.isArray(state.data)) return false;
    const trail = new Set(seen);
    trail.add(name);
    if (definition.derive) return hasCachedSnapshot(definition.derive.from, trail);
    const sql = cachedSql(definition, trail);
    return sql !== null && cache.get(name)?.sql === sql;
  };
  /** A signature of a query's definition and resolved statement along its dependency chain. */
  const contextScopeSignature = (name: string, seen = new Set<string>()): string => {
    if (seen.has(name)) return 'cycle';
    const definition = get().pageQueries[name];
    if (!definition) return 'missing';
    const trail = new Set(seen);
    trail.add(name);
    const dependency = definition.contextQuery || definition.derive?.from;
    let resolved: string | null;
    try {
      resolved = statementOf(definition, definition.contextQuery ? null : (window as any).capiscoSelectedRow);
    } catch {
      resolved = null;
    }
    return JSON.stringify([
      name,
      definition.datasetId,
      definition.kind,
      definition.sql,
      definition.providerId ?? null,
      definition.params ?? null,
      resolved,
      dependency ? contextScopeSignature(dependency, trail) : null
    ]);
  };
  return { rootOf, cachedSql, hasCachedSnapshot, contextScopeSignature };
};
