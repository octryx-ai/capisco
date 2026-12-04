import { SortStep, ColumnType } from '../utils/filterModel';
import { CountMode } from '../utils/serverMode';
import { ValueCount } from '../utils/valuesFilter';

export interface ComponentLike {
  id?:string;
  properties?: Record<string, any>;
  dataSource?: string;
}

/**
 * What the tile knows about the completeness of its result. Without this information the tile used to
 * present the loaded row count as the result.
 */
export interface LoadState {
  /** The result is cut off at the load limit, there are more rows. */
  truncated: boolean;
  /** The limit the data was loaded with (null = the server's limit). */
  limit: number | null;
}

/**
 * How the rows currently on screen came about. The tile MUST know this for the run whose rows are on screen
 * now - not for the one that is configured.
 */
export interface ServerState {
  /** The displayed rows are filtered, sorted and paged server-side. */
  active: boolean;
  /**
   * Column filters that could not be translated to SQL. A non-empty list
   * means the tile has fallen back to filtering in the browser.
   */
  openColumns: string[];
  /** Why server-side was not possible - for the notice shown to the user. */
  reason: 'translation' | 'multiSource' | 'rejected' | null;
  /**
   * The total was not measured because counting this query costs more than
   * the budget. The rows are the result all the same - only the exact total
   * is missing, and the pager says so instead of inventing one.
   */
  countSkipped: boolean;
  /**
   * Is there a page after the one on screen? Known without a total, because
   * the page query asks for one row more than it shows.
   */
  hasNextPage: boolean;
  /**
   * The count stopped at its cap: the set has MORE rows than the total says.
   * The pager shows "more than N" and offers no last page.
   */
  totalCapped: boolean;
  /**
   * The page is on screen, its total is still being counted. The count never
   * holds the page back - it arrives when it arrives, or not at all.
   */
  countPending: boolean;
}

/**
 * Filter, sort and page server-side. The base query is wrapped as a sub-query and gets WHERE, ORDER BY and
 * LIMIT/OFFSET attached; the total comes from a second query with the same WHERE.
 */
export interface ServerPaginationParams {
  enabled: boolean;
  page: number;
  pageSize: number;
  /** Sorting, in the order in which the user set it. */
  sort: SortStep[];
  /** The tile's `api.getFilterModel()`. */
  filterModel: Record<string, any> | null;
  /** The tile's ColumnType - decides between day and second precision. */
  columnType: ColumnType;
  setTotal: (n: number | null) => void;
  setPage: (n: number) => void;
  setServerState: React.Dispatch<React.SetStateAction<ServerState>>;
  lastBaseQueryRef: React.MutableRefObject<string | null>;
  /**
   * Milliseconds the total-count query may take. Above that the tile stops
   * asking for it on this query - see {@link ServerState.countSkipped}.
   */
  countBudgetMs: number;
  /**
   * The base query whose count proved too expensive, remembered across loads.
   * Keyed on the UNFILTERED query on purpose: what makes the count expensive
   * is the shape of the query, not the filter on top of it.
   */
  slowCountRef: React.MutableRefObject<string | null>;
  /** exact, capped (default) or off - the tile's own choice. */
  countMode?: CountMode;
  /** Where a capped count stops; the pager then says "more than". */
  countCap?: number;
}

interface UseTableDataParams {
  component: ComponentLike & { dataset?: any };
  editMode: boolean;
  applyFiltersToQuery: (query: string) => string;
  buildQueryWithVisibleColumns: (query: string) => string;
  requiredFiltersSatisfied: () => { ok: boolean; message?: string };
  setRowData: React.Dispatch<React.SetStateAction<any[]>>;
  setError: (value: string | null) => void;
  setLoading: (value: boolean) => void;
  loadingRef: React.MutableRefObject<boolean>;
  setColumnDataTypes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  /** Schema of the data result actually displayed; never a COUNT response. */
  onColumnsLoaded?: (names: string[]) => void;
  serverPagination?: ServerPaginationParams;
  /** Receives whether the result is complete. */
  setLoadState?: (stand: LoadState) => void;
  /**
   * Receives whether the result is LARGER than the load limit - the one fact that decides whether filtering
   * in the browser is still honest. Set only where a limited load actually measured it.
   */
  setOverLimit?: (over: boolean) => void;
  /**
   * Raised limit from "load more". Overrides the tile's own setting, applies
   * only to this session and is reset when the data source changes.
   */
  limitOverride?: number | null;
}

/** No filter active - the normal case, so the tile is never left without an answer. */
const NO_SERVER_STATE: ServerState = {
  active: false,
  openColumns: [],
  reason: null,
  countSkipped: false,
  hasNextPage: false,
  totalCapped: false,
  countPending: false
};

export interface UseTableDataResult {
  loadData: (options?: { reuseNamedSnapshot?: boolean }) => Promise<void>;
  /**
   * The values of one column with their row counts from the server under the other column filters, for the value-list
   * filter when the tile does not hold its whole result: the page's own statement wrapped in a GROUP BY, filter values
   * as parameters. null when the tile cannot ask (named page query, external data source, open placeholders).
   */
  loadDistinctValues: (field: string, otherModel: Record<string, any> | null, columnType?: ColumnType)
    => Promise<{ values: ValueCount[]; capped: boolean } | null>;
  /**
   * Resolves when the total count started by the last load has settled. The
   * tile never waits for it - only a test does.
   */
  whenCounted: () => Promise<void>;
}

export { NO_SERVER_STATE };
export type { UseTableDataParams };
