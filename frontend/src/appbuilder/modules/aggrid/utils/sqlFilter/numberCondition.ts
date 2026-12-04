import { Part, SCALAR_COMPARATORS, asNumber, blankSql, notBlankSql } from './sqlFilterFragments';

/**
 * Numeric condition; `inRange` is exclusive because AG Grid evaluates it so without `inRangeInclusive`.
 * `notEqual` has no NULL branch: for numbers AG Grid does not let empty cells through, unlike for text.
 */
export const numberCondition = (
  field: string,
  kind: string,
  value: unknown,
  to: unknown
): Part | null => {
  if (kind === 'blank') return { sql: blankSql(field), parameter: [] };
  if (kind === 'notBlank') return { sql: notBlankSql(field), parameter: [] };

  const from = asNumber(value);
  if (from === null) return null;

  if (kind === 'inRange') {
    const upperValue = asNumber(to);
    if (upperValue === null) return null;
    return { sql: `(${field} > ? AND ${field} < ?)`, parameter: [from, upperValue] };
  }

  const chars = SCALAR_COMPARATORS[kind];
  return chars ? { sql: `${field} ${chars} ?`, parameter: [from] } : null;
};
