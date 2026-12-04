import { toNumber } from '../viz';

/** Aggregations a KPI widget offers over all rows of one column. */
export const AGGREGATES = ['first', 'sum', 'avg', 'count', 'countTrue', 'countFalse', 'min', 'max', 'ratio'] as const;
export type Aggregate = typeof AGGREGATES[number];

const truthy = (value: any): boolean | null => {
  if (value === true || value === false) return value;
  const text = String(value ?? '').trim().toLowerCase();
  if (text === 'true') return true;
  if (text === 'false') return false;
  return null;
};

/**
 * One value from all rows of a column. count counts present values (all rows
 * without a field);
 * countTrue/countFalse count yes/no columns (true, "true" - nothing else).
 */
export const aggregate = (rows: any[], field: string, agg: string, denominatorField?: string): number | null => {
  // ratio: sum of the field over the sum of denominatorField - a share over several rows (e.g. one per tenant), which an
  // average of the rows' own shares would weigh wrongly.
  if (agg === 'ratio') {
    const sum = (f: string) => rows.map((r) => toNumber(r?.[f])).filter((n): n is number => n !== null).reduce((a, b) => a + b, 0);
    if (!denominatorField) return null;
    const below = sum(denominatorField);
    return below === 0 ? null : sum(field) / below;
  }
  if (agg === 'count' && !field) return rows.length;
  if (agg === 'count') return rows.filter((r) => r?.[field] !== undefined && r?.[field] !== null).length;
  if (agg === 'countTrue') return rows.filter((r) => truthy(r?.[field]) === true).length;
  if (agg === 'countFalse') return rows.filter((r) => truthy(r?.[field]) === false).length;
  const values = rows
    .map((r) => toNumber(r?.[field]))
    .filter((n): n is number => n !== null);
  if (values.length === 0) return null;
  switch (agg) {
    case 'sum': return values.reduce((a, b) => a + b, 0);
    case 'avg': return values.reduce((a, b) => a + b, 0) / values.length;
    case 'min': return Math.min(...values);
    case 'max': return Math.max(...values);
    case 'first':
    default: return values[0];
  }
};
