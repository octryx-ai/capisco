import { substituteVarsSql } from './textResolve';
import { buildStatement } from '../store/slices/pageQuerySlice';

/**
 * "Check page" stage 0: does every query stored in the page still run? Queries are collected from the known
 * places (see {@link LOCATIONS}) plus a deep scan reporting any other SQL-like key as "other", so nothing is missed.
 */

/** Where a query can sit inside the layout. */
export type QueryLocation =
  /** layout.queries[] - the named page queries (including the Cypher variant) */
  | 'pageQuery'
  /** properties.query - a tile's own SQL */
  | 'query'
  /** properties.detailQuery - the reload query of a detail tile */
  | 'detailQuery'
  /** properties.optionsQuery - the value list of a select field */
  | 'optionsQuery'
  /** found by the deep scan: a key the list above does not know */
  | 'other';

/**
 * Keys under `properties` the runtime sends as a query: `query` and `detailQuery` always do.
 * `optionsQuery` may hold a named page query instead, so there only statement-like text counts.
 */
const LOCATIONS: Record<string, { location: QueryLocation; statementOnly: boolean }> = {
  query: { location: 'query', statementOnly: false },
  detailQuery: { location: 'detailQuery', statementOnly: false },
  optionsQuery: { location: 'optionsQuery', statementOnly: true }
};

/**
 * Does the text look like a statement? Deliberately coarse (SELECT/WITH, MATCH/UNWIND) and only used for doubtful places.
 */
const STATEMENT = /^\s*(SELECT|WITH|MATCH|UNWIND)\b/i;

/** Keys that could hold a query at all (deep scan). */
const SUSPICIOUS = /(query|sql)$/i;

export interface FoundQuery {
  /** Unique within one run - the path inside the document. */
  key: string;
  /** What appears in the report, e.g. "grid-1 (aggrid) · query". */
  label: string;
  location: QueryLocation;
  /** `cypher` only for named page queries with kind=cypher. */
  kind: 'sql' | 'cypher';
  /** The text as it stands in the layout - with placeholders. */
  rawSql: string;
  componentId?: string;
  componentType?: string;
  /** Data source the runtime sends it to. */
  datasetId?: string;
  /** External data source (component.dataSource, its key) - see checkInSequence. */
  dataSourceKey?: string;
  graphName?: string;
  returnColumns?: string;
}

interface Context {
  componentId?: string;
  componentType?: string;
  datasetId?: string;
  dataSourceKey?: string;
}

const text = (value: unknown): string | undefined => {
  if (typeof value === 'string') {
    const t = value.trim();
    return t.length > 0 ? t : undefined;
  }
  if (typeof value === 'number') return String(value);
  return undefined;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A tile's data source, read from both real spellings: `component.dataset` and `component.properties.dataset`.
 * Where both exist they carry the same value.
 */
const sourceOf = (node: Record<string, unknown>): Pick<Context, 'datasetId' | 'dataSourceKey'> => {
  const props = isObject(node.properties) ? node.properties : {};
  return {
    datasetId: text(props.dataset) ?? text(node.dataset),
    dataSourceKey: text(node.dataSource) ?? text(props.dataSource)
  };
};

const caption = (context: Context, what: string): string => {
  const tile = context.componentId
    ? `${context.componentId}${context.componentType ? ` (${context.componentType})` : ''}`
    : null;
  return tile ? `${tile} · ${what}` : what;
};

/**
 * Collects EVERY query stored in the layout.
 *
 * @param layout the layout document (already parsed JSON)
 */
export const collectQueries = (layout: unknown): FoundQuery[] => {
  const found: FoundQuery[] = [];
  /** Paths the structured route already has - the deep scan does not repeat them. */
  const taken = new Set<string>();

  if (!isObject(layout)) return found;

  // ------------------------------------------------------------- named queries
  // layout.queries[]: defined once, used by any number of tiles via its name.
  // They do NOT sit on a tile and would be missing entirely from a scan that
  // only walks components.
  const queries = Array.isArray(layout.queries) ? layout.queries : [];
  queries.forEach((entry, i) => {
    if (!isObject(entry)) return;
    const sql = text(entry.sql);
    const path = `queries[${i}].sql`;
    taken.add(path);
    if (!sql) return;
    const name = text(entry.name) ?? `#${i}`;
    const kind = text(entry.kind) === 'cypher' ? 'cypher' : 'sql';
    found.push({
      key: path,
      label: `${name} (${kind === 'cypher' ? 'Cypher' : 'SQL'})`,
      location: 'pageQuery',
      kind,
      rawSql: sql,
      datasetId: text(entry.datasetId),
      graphName: text(entry.graphName),
      returnColumns: text(entry.returnColumns)
    });
  });

  // -------------------------------------------------------------- tile queries
  const walk = (node: unknown, path: string, context: Context): void => {
    if (Array.isArray(node)) {
      node.forEach((k, i) => walk(k, `${path}[${i}]`, context));
      return;
    }
    if (!isObject(node)) return;

    // A tile is recognised by its `type` - from here on its id and its data
    // source apply to everything below it.
    let own = context;
    if (text(node.type) && (isObject(node.properties) || node.dataset !== undefined)) {
      own = {
        componentId: text(node.id) ?? context.componentId,
        componentType: text(node.type),
        ...sourceOf(node)
      };
    }

    const props = isObject(node.properties) ? node.properties : null;
    if (props) {
      for (const [key, rule] of Object.entries(LOCATIONS)) {
        const sql = text(props[key]);
        const subPath = `${path}.properties.${key}`;
        taken.add(subPath);
        if (!sql) continue;
        if (rule.statementOnly && !STATEMENT.test(sql)) continue;
        found.push({
          key: subPath,
          label: caption(own, key),
          location: rule.location,
          kind: 'sql',
          rawSql: sql,
          componentId: own.componentId,
          componentType: own.componentType,
          datasetId: own.datasetId,
          dataSourceKey: own.dataSourceKey
        });
      }
    }

    for (const [key, value] of Object.entries(node)) {
      const subPath = `${path}.${key}`;
      // The net underneath: a key that LOCATIONS does not know but whose
      // content looks like a statement. Better checked once too often than a
      // place missed.
      const raw = text(value);
      if (raw && SUSPICIOUS.test(key) && STATEMENT.test(raw) && !taken.has(subPath)) {
        taken.add(subPath);
        found.push({
          key: subPath,
          label: caption(own, key),
          location: 'other',
          kind: 'sql',
          rawSql: raw,
          componentId: own.componentId,
          componentType: own.componentType,
          datasetId: own.datasetId,
          dataSourceKey: own.dataSourceKey
        });
        continue;
      }
      if (typeof value === 'object' && value !== null) {
        walk(value, subPath, own);
      }
    }
  };

  walk(layout.containers, 'containers', {});
  return found;
};

/**
 * Both placeholder forms: ${name} and the tabs tile's $name.
 * The negative lookahead keeps Postgres dollar quoting ($tag$ ... $tag$) from matching.
 */
const PLACEHOLDER = /\$\{([^}]+)\}|\$([A-Za-z_][A-Za-z0-9_]*)(?![A-Za-z0-9_$])/g;

/** Field name of the probe row for a placeholder of any form. */
const probeField = (name: string): string => `checkvalue_${name.replace(/[^A-Za-z0-9_]/g, '_')}`;

/**
 * Substitutes placeholders with SQL NULL (via substituteVarsSql and a probe row) so the check never fails on a
 * syntax error the page doesn't have. Placeholders already in quotes get the empty string, as on the page.
 */
export const checkSql = (rawSql: string): string => {
  const probeRow: Record<string, unknown> = {};
  const rewritten = String(rawSql || '').replace(
    PLACEHOLDER,
    (_matches, braced: string | undefined, bare: string | undefined) => {
      const field = probeField(String(braced ?? bare ?? '').trim());
      probeRow[field] = null;
      return `\${${field}}`;
    }
  );
  return substituteVarsSql(rewritten, probeRow, {});
};

/** How a single query turned out. */
export type Outcome =
  /** the database executed the statement */
  | 'green'
  /** the statement is wrong - the page author's job */
  | 'red'
  /** not checkable (no data source, time limit, database unreachable) */
  | 'grey';

export interface QueryResult {
  query: FoundQuery;
  outcome: Outcome;
  /** The statement that was sent, after placeholder substitution. */
  sql?: string;
  /**
   * The same statement as the server really executed it - including tenant
   * filter and row-level permissions. It can differ from `sql`; if it does,
   * that difference is exactly the explanation.
   */
  sqlServer?: string;
  durationMs?: number;
  rows?: number;
  /** Plain text: on red the database's message, on grey the reason. */
  message?: string;
  /** i18n key of the interpretation, if the backend supplied one. */
  messageKey?: string;
  /** Column/table/function it hangs on. */
  identifier?: string;
  sqlState?: string;
}

/** What the caller contributes: send off a query and report back. */
export type Executor = (
  query: FoundQuery,
  sql: string
) => Promise<Omit<QueryResult, 'query' | 'sql'>>;

/**
 * Runs the collected queries one after another to keep the load small (each with `limit 1`).
 * An error in one query does not abort the run; all are checked before reporting.
 */
export const checkInSequence = async (
  queries: FoundQuery[],
  execute: Executor,
  onResult?: (result: QueryResult, index: number) => void
): Promise<QueryResult[]> => {
  const results: QueryResult[] = [];
  for (let i = 0; i < queries.length; i++) {
    const query = queries[i];
    const result = await checkOne(query, execute);
    results.push(result);
    onResult?.(result, i);
  }
  return results;
};

const checkOne = async (query: FoundQuery, execute: Executor): Promise<QueryResult> => {
  // Without a data source the tile cannot send this query in production
  // either. That is neither green nor red - it is a finding for the static
  // page check (stage 1) and explicitly grey here.
  if (!query.datasetId && !query.dataSourceKey) {
    return { query, outcome: 'grey', message: 'pageCheck.reason.noDataset' };
  }
  if (!query.datasetId && query.dataSourceKey) {
    return { query, outcome: 'grey', message: 'pageCheck.reason.externalSource' };
  }

  let sql: string;
  try {
    // With kind=cypher this is where the graph call is built. buildStatement
    // rejects invalid graph names and column lists - that is a genuine
    // configuration error and therefore red, not grey.
    sql = buildStatement(
      {
        name: query.label,
        datasetId: query.datasetId ?? '',
        sql: query.rawSql,
        kind: query.kind,
        graphName: query.graphName,
        returnColumns: query.returnColumns
      },
      checkSql(query.rawSql)
    );
  } catch (error: any) {
    return {
      query,
      outcome: 'red',
      message: error instanceof Error ? error.message : String(error)
    };
  }

  try {
    const part = await execute(query, sql);
    return { query, sql, ...part };
  } catch (error: any) {
    // The executor itself failed (network, cancellation). That says nothing
    // about the query - so grey rather than red.
    return {
      query,
      sql,
      outcome: 'grey',
      message: error instanceof Error ? error.message : String(error)
    };
  }
};

/** Counter for the head of the report. */
export const countResults = (results: QueryResult[]): { green: number; red: number; grey: number } => ({
  green: results.filter(b => b.outcome === 'green').length,
  red: results.filter(b => b.outcome === 'red').length,
  grey: results.filter(b => b.outcome === 'grey').length
});
