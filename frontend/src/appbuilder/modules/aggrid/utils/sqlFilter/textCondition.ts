import { Part, blankSql, forLike, hasText, notBlankSql } from './sqlFilterFragments';

/**
 * Text condition, compared case-insensitively via `CAST(... AS TEXT)` so a text filter on a numeric column works.
 * `notEqual`/`notContains` add `IS NULL OR` because AG Grid lets empty cells through for exactly these two.
 */
export const textCondition = (field: string, kind: string, value: unknown): Part | null => {
  if (kind === 'blank') return { sql: blankSql(field), parameter: [] };
  if (kind === 'notBlank') return { sql: notBlankSql(field), parameter: [] };
  if (!hasText(value)) return null;

  const text = String(value);
  const asText = `CAST(${field} AS TEXT)`;
  switch (kind) {
    case 'contains':
      return { sql: `${asText} ILIKE ('%' || ? || '%')`, parameter: [forLike(text)] };
    case 'notContains':
      return {
        sql: `(${field} IS NULL OR ${asText} NOT ILIKE ('%' || ? || '%'))`,
        parameter: [forLike(text)]
      };
    case 'equals':
      return { sql: `LOWER(${asText}) = LOWER(?)`, parameter: [text] };
    case 'notEqual':
      return { sql: `(${field} IS NULL OR LOWER(${asText}) <> LOWER(?))`, parameter: [text] };
    case 'startsWith':
      return { sql: `${asText} ILIKE (? || '%')`, parameter: [forLike(text)] };
    case 'endsWith':
      return { sql: `${asText} ILIKE ('%' || ?)`, parameter: [forLike(text)] };
    default:
      return null;
  }
};
