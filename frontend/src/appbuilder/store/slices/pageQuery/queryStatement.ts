import { translate } from '../../../utils/translate';
import { resolveAll, resolveAllSql } from '../../../utils/textResolve';
import { sqlFor, registeredMode } from '../../../utils/registeredQuery';
import { chartValuesOf } from '../../../chartquery/chartQueryBindings';
import type { PageQueryDef } from './pageQueryDef';

/**
 * Resolves the provider params against selection/filters/page parameters as plain text (no SQL quoting).
 * A param resolving to an empty string is omitted: an empty filter is no filter, as with SQL.
 */
export const resolveProviderParams = (def: PageQueryDef, row?: Record<string, any> | null): Record<string, string | number | boolean> => {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(def.params || {})) {
    if (value === null || value === undefined) continue;
    const resolved = typeof value === 'string' ? resolveAll(value, row) : value;
    if (resolved === '') continue;
    out[key] = resolved;
  }
  return out;
};

/**
 * The resolved request signature of a query: the statement for SQL/Cypher, provider id plus params for kind=provider.
 * Used for cache, dedupe and snapshot reuse alike.
 */
export const statementOf = (def: PageQueryDef, row?: Record<string, any> | null): string => {
  if (def.kind === 'provider') {
    const providerId = String(def.providerId || '').trim();
    if (!/^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*)+$/.test(providerId)) {
      throw new Error(translate('pageQuery.invalidProvider', 'Invalid data provider: "{{provider}}"', { provider: providerId }));
    }
    return JSON.stringify(['provider', providerId, resolveProviderParams(def, row)]);
  }
  // In the viewer the server holds the chart description, so name + values identify the request; in the editor the draft and dataset count too.
  if (def.kind === 'chart') {
    const values = chartValuesOf(def, row);
    return JSON.stringify(registeredMode() ? ['chart', def.name, values] : ['chart', String(def.datasetId ?? ''), def.chart ?? null, values]);
  }
  // In the viewer an SQL or Cypher query names its registered statement; for Cypher the server builds the AGE call.
  if ((def.kind || 'sql') === 'sql' || registeredMode()) return sqlFor(def.sql, row, true);
  return buildStatement(def, resolveAllSql(def.sql, row));
};

/**
 * Builds the statement for the backend; kind=cypher is wrapped in the AGE call with a validated graph name and column list.
 * The Cypher body sits in a dollar-quoted block, so a body containing "$$" aborts the build rather than sending a broken statement.
 */
export const buildStatement = (def: PageQueryDef, resolvedSql: string): string => {
  if ((def.kind || 'sql') !== 'cypher') return resolvedSql;

  const graph = String(def.graphName || '').trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(graph)) {
    throw new Error(translate('pageQuery.invalidGraphName',
      'Invalid graph name for a Cypher query: "{{graph}}"', { graph }));
  }
  const body = resolvedSql.trim().replace(/;\s*$/, '');
  if (body.includes('$$')) {
    throw new Error(translate('pageQuery.cypherDollarDollar',
      'A Cypher query must not contain the sequence $$'));
  }
  const columns = String(def.returnColumns || 'v agtype').trim();
  if (!/^[A-Za-z0-9_ ,]+$/.test(columns)) {
    throw new Error(translate('pageQuery.invalidColumnList',
      'Invalid column list for a Cypher query: "{{columns}}"', { columns }));
  }
  return `SELECT * FROM cypher('${graph}', $$ ${body} $$) AS (${columns})`;
};
