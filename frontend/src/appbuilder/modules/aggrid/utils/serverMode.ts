/**
 * When a grid tile filters, sorts and pages on the server. Why this file exists -------------------- A tile
 * loads at most `dataLimit` rows and then filters over exactly those.
 */
import { asLimit, Env } from '../../../utils/rowLimit';

/** What the author configured. */
export enum ServerMode {
  /** Server-side as soon as the result is larger than the load limit. */
  AUTO = 'auto',
  /** Always server-side, whatever the size. */
  ALWAYS = 'always',
  /** Never - filter and sort in the browser over the loaded rows. */
  NEVER = 'never'
}

/**
 * Read the tile's setting. The stored values `'true'`/`'false'` predate the three-way choice and keep their
 * meaning exactly: a tile that someone ticked stays always-on.
 */
export const readServerMode = (value: unknown): ServerMode => {
  if (value === ServerMode.ALWAYS || value === 'true') return ServerMode.ALWAYS;
  if (value === ServerMode.NEVER || value === 'false') return ServerMode.NEVER;
  return ServerMode.AUTO;
};

/** Does this tile work server-side right now? */
export const serverSideNow = (mode: ServerMode, overLimit: boolean): boolean =>
  mode === ServerMode.ALWAYS || (mode === ServerMode.AUTO && overLimit);

/**
 * How long the total-count query may take before the tile stops asking for it. The COUNT is the one part of
 * server-side working that the user gets nothing visible for beyond an exact total: the page itself comes
 * from its own query and is already correct without it.
 */
const BUDGET_FALLBACK_MS = 1000;
const CAP_FALLBACK = 10000;

/**
 * Values the server writes into index.html at start (APP_TABLE_COUNT_BUDGET_MS,
 * APP_TABLE_COUNT_CAP) - so an operator changes them with an environment
 * variable and a restart, not with a new build.
 */
const runtime = (name: string): string | undefined => {
  const value = typeof window !== 'undefined' ? (window as any)[name] : undefined;
  return value === undefined || value === null ? undefined : String(value);
};

/**
 * Budget in this order: the tile's own setting, the runtime value from the
 * server, the build-time variable, then one second.
 */
export const countBudgetMs = (env?: Env, tileValue?: unknown): number =>
  asLimit(tileValue)
  ?? asLimit(runtime('__APP_TABLE_COUNT_BUDGET_MS__'))
  ?? asLimit((env ?? { REACT_APP_TABLE_COUNT_BUDGET_MS: process.env.REACT_APP_TABLE_COUNT_BUDGET_MS })
    .REACT_APP_TABLE_COUNT_BUDGET_MS)
  ?? BUDGET_FALLBACK_MS;

/** Where a capped count stops: the tile's setting, the runtime value, 10,000. */
export const countCap = (tileValue?: unknown): number =>
  asLimit(tileValue) ?? asLimit(runtime('__APP_TABLE_COUNT_CAP__')) ?? CAP_FALLBACK;

/** How a tile counts its total when it works server-side. */
export enum CountMode {
  /**
   * Count up to the cap, then say "more than". The default: on a query that
   * can stream it costs about as much as a few pages, and a pager does not
   * need to know whether it is 2.9 million or 3 million.
   */
  CAPPED = 'capped',
  /** The exact figure, within the budget. */
  EXACT = 'exact',
  /** No total at all - the pager works from "is there a next page". */
  OFF = 'off'
}

export const readCountMode = (value: unknown): CountMode => {
  if (value === CountMode.EXACT) return CountMode.EXACT;
  if (value === CountMode.OFF) return CountMode.OFF;
  return CountMode.CAPPED;
};
