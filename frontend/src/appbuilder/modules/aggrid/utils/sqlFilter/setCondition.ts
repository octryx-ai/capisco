import { Part } from './sqlFilterFragments';

/**
 * Set filter (yes/no and value list): compared via TEXT ignoring case, except a pure number list (decimal
 * text differs). No ticked value shows nothing, as in AG Grid; every value is a `?
 */
export const setCondition = (field: string, values: unknown): Part | null => {
  if (!Array.isArray(values)) return null;
  if (values.length === 0) return { sql: 'FALSE', parameter: [] };

  const actual = values.filter(w => w !== null && w !== undefined);
  const withEmpty = actual.length !== values.length;
  const numbers = actual.length > 0 && actual.every(w => typeof w === 'number' && Number.isFinite(w));

  const parts: string[] = [];
  const parameter: unknown[] = [];
  if (numbers) {
    parts.push(`${field} IN (${actual.map(() => '?').join(', ')})`);
    parameter.push(...actual);
  } else if (actual.length > 0) {
    parts.push(`LOWER(CAST(${field} AS TEXT)) IN (${actual.map(() => '?').join(', ')})`);
    parameter.push(...actual.map(w => String(w).toLowerCase()));
  }
  if (withEmpty) {
    parts.push(`${field} IS NULL`);
  }
  return { sql: `(${parts.join(' OR ')})`, parameter };
};
