/** A translated condition: SQL text with `?` placeholders and their values in order. */
export interface Part {
  sql: string;
  parameter: unknown[];
}

/**
 * What may enter the statement text as a column name, the same pattern as the backend's write path.
 * A column name cannot be a parameter, so anything else is discarded and reported.
 */
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Column for the statement text, quoted because Postgres folds unquoted names to lower case.
 * The condition targets the wrapped query's result, whose names are spelled exactly as returned.
 */
export const quotedColumn = (field: string): string | null =>
  IDENTIFIER.test(field) ? `"${field}"` : null;

/**
 * Escape wildcards so a search for "50%" keeps the percent sign literal.
 * Backslash first, otherwise the own escape characters get escaped again.
 */
export const forLike = (value: unknown): string =>
  String(value).replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');

/** A text that can be filtered with - empty/missing does not count. */
export const hasText = (value: unknown): boolean =>
  value !== null && value !== undefined && String(value) !== '';

/** A number that can be filtered with. */
export const asNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

/**
 * "Blank" in AG Grid's sense (`isBlank`): NULL or nothing but whitespace.
 * The detour via TEXT applies the same rule to text and numeric columns.
 */
export const blankSql = (field: string): string =>
  `(${field} IS NULL OR BTRIM(CAST(${field} AS TEXT)) = '')`;

export const notBlankSql = (field: string): string =>
  `(${field} IS NOT NULL AND BTRIM(CAST(${field} AS TEXT)) <> '')`;

/** SQL comparison operators of AG Grid's scalar (number and date) filter types. */
export const SCALAR_COMPARATORS: Record<string, string> = {
  equals: '=',
  notEqual: '<>',
  greaterThan: '>',
  greaterThanOrEqual: '>=',
  lessThan: '<',
  lessThanOrEqual: '<='
};
