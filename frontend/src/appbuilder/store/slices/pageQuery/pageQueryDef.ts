import type { ChartSpec } from '../../../chartquery/types';

export type QueryTrigger = 'selection' | 'filters' | 'params' | 'data';

/**
 * Kind of query: `sql` (default), `cypher` (Apache AGE, wrapped in `SELECT * FROM cypher(...)` over the same JDBC source),
 * `provider` (a server-side registered data provider with params instead of SQL) or `chart` (a chart description the server turns into SQL).
 */
export type QueryKind = 'sql' | 'cypher' | 'provider' | 'chart';

export interface PageQueryDef {
  /** Unique name on the page, e.g. "tickets", referenced as {{queries.tickets.data}}. */
  name: string;
  /** What the query delivers, in plain words; the page's query overview shows it instead of the technical name. */
  description?: string;
  /** Query language. If absent, SQL is assumed. */
  kind?: QueryKind;
  /** For kind=cypher only: name of the AGE graph. */
  graphName?: string;
  /** For kind=cypher only: column list of the AS clause, e.g. "source agtype, target agtype"; default "v agtype". */
  returnColumns?: string;
  /** Id of the dataset the SQL runs against (not used by kind=provider) */
  datasetId: string | number;
  /** SQL with placeholders (${field}, ${param.x}, ${filter.x}); empty for kind=provider */
  sql: string;
  /** For kind=provider only: id of the registered server-side provider. */
  providerId?: string;
  /**
   * For kind=provider: declared provider parameters; for kind=chart: page value name -> placeholder ("${filter.tenant}").
   * String values may carry placeholders.
   */
  params?: Record<string, string | number | boolean | null>;
  /** For kind=provider: the provider's required parameters, noted when it was chosen; without it the catalogue decides. */
  requiredParams?: string[];
  /** For kind=chart only: the chart description. */
  chart?: ChartSpec;
  /** Rerun automatically every n ms while the page is visible (any kind, min 5000). */
  refreshIntervalMs?: number;
  /**
   * Live update chosen by the viewer: a page filter whose value is the interval ("off", "15s", "1m" or seconds).
   * While set, the filter alone decides (refreshIntervalMs is ignored) and only queries a mounted widget shows are rerun.
   */
  refreshFrom?: string;
  /**
   * Rerun every fastRefreshIntervalMs (min 1000) while the first row matches fastRefreshWhile, e.g. {"field": "status", "in": ["link_ready", ""]}.
   * Outside it refreshIntervalMs applies.
   */
  fastRefreshIntervalMs?: number;
  fastRefreshWhile?: { field: string; in: Array<string | number | null> };
  /** Opt-in: only bound ${input.name} changes rerun this query. */
  autoRunOnInput?: boolean;
  inputDebounceMs?: number;
  inputMinChars?: number;
  /** Run when the page loads (default true) */
  runOnLoad?: boolean;
  /** Opt-in: wait for the first mounted queryName consumer, then follow normal refresh triggers. */
  loadOnFirstUse?: boolean;
  /** Runs on load, but only after the other load queries have answered (data for tabs not open yet). */
  background?: boolean;
  /** Triggers that cause a rerun (default: derived from the SQL) */
  dependsOn?: QueryTrigger[];
  /** Await one unique row from this named query; SQL row placeholders bind to that row. */
  contextQuery?: string;
  /** Row limit for this query */
  limit?: number;
  /** Cache duration in ms for identical resolved SQL (default 1500) */
  cacheTtlMs?: number;
  /** Optional backend query timeout; omitted retains the server default. */
  timeoutMs?: number;
  /** Keep this loaded snapshot on filter events resolving to the exact same SQL. Explicit refresh still refetches. */
  reuseOnSameSqlFilters?: boolean;
  /** Local view of another query; no SQL, dataset access or independent network request. */
  derive?: {
    from: string;
    where?: Record<string, string | number | boolean | null>;
    /** Explicit output column -> input column mapping. Omit to retain all columns. */
    columns?: Record<string, string>;
    /** Text search from a page filter (${filter.<filter>}): keeps rows whose joined fields contain the text, case-insensitive. */
    search?: { filter: string; fields: string[] };
  };
  /** Higher priority starts first when queued; independent completion is unchanged. */
  priority?:number;
}
