/**
 * The row limit of a grid tile, in one configurable place for fetching, the caption and "load more".
 * Loaded rows must not be reported as the full result, since filtering a truncated set falsely looks complete.
 */

/** The limits, read from the environment. */
export interface RowLimits {
  /**
   * Limit for tiles that set none themselves. `null` means: send no limit of
   * our own, in which case the server's cap applies.
   */
  defaultLimit: number | null;
  /** Factor by which "load more" raises the limit. */
  factor: number;
  /** Ceiling that "load more" does not go beyond. */
  maximum: number;
}

/** Fallbacks when the environment says nothing. */
const FALLBACK: RowLimits = {
  defaultLimit: null,
  factor: 5,
  // Matches the server cap dataset.query.max-rows. Loading higher would mean
  // running into the cap and still being truncated.
  maximum: 20000
};

/**
 * Raw values from the environment.
 *
 * The names are spelled out because Vite replaces exactly these strings at
 * build time (see `define` in vite.config.js) - a computed access such as
 * process.env[name] would hit a `process` that does not exist at runtime.
 */
export type Env = Record<string, string | undefined>;

const fromEnv = (): Env => ({
  REACT_APP_TABLE_ROW_LIMIT: process.env.REACT_APP_TABLE_ROW_LIMIT,
  REACT_APP_TABLE_ROW_LIMIT_FACTOR: process.env.REACT_APP_TABLE_ROW_LIMIT_FACTOR,
  REACT_APP_TABLE_ROW_LIMIT_MAX: process.env.REACT_APP_TABLE_ROW_LIMIT_MAX
});

/** A positive integer out of a text - otherwise `null`. */
export const asLimit = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? Math.floor(value) : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text === '') return null;
  const number = Number.parseInt(text, 10);
  return Number.isNaN(number) || number <= 0 ? null : number;
};

/** The limits in force. `env` is for tests only. */
export const rowLimits = (env: Env = fromEnv()): RowLimits => {
  const factor = asLimit(env.REACT_APP_TABLE_ROW_LIMIT_FACTOR);
  return {
    defaultLimit: asLimit(env.REACT_APP_TABLE_ROW_LIMIT),
    // A factor of 1 would turn "load more" into a loop with no progress
    factor: factor !== null && factor > 1 ? factor : FALLBACK.factor,
    maximum: asLimit(env.REACT_APP_TABLE_ROW_LIMIT_MAX) ?? FALLBACK.maximum
  };
};

/**
 * The limit this tile loads with: its own setting, otherwise the default limit.
 * `null` means "send none" - then the server caps it.
 */
export const tileLimit = (dataLimit: unknown, env?: Env): number | null =>
  asLimit(dataLimit) ?? rowLimits(env).defaultLimit;

/**
 * The next step for "load more", or `null` when the tile already hits the ceiling or the server cap.
 * Then the button disappears but the truncation notice stays.
 */
export const nextLimit = (current: number | null, env?: Env): number | null => {
  if (current === null) return null;
  const { factor, maximum } = rowLimits(env);
  const next = Math.min(current * factor, maximum);
  return next > current ? next : null;
};

export interface TruncationInfo {
  /** The server's answer. `undefined`/`null` = it said nothing about it. */
  hasMore?: boolean | null;
  /** Number of rows actually delivered. */
  rows: number;
  /** The limit that was loaded with. */
  limit: number | null;
}

/**
 * Whether the result is truncated: the server's answer always applies, including `false`.
 * If it is silent (external sources in the viewer), an exhausted limit means there is probably more.
 */
export const isTruncated = ({ hasMore, rows, limit }: TruncationInfo): boolean => {
  if (typeof hasMore === 'boolean') return hasMore;
  return limit !== null && rows >= limit;
};
