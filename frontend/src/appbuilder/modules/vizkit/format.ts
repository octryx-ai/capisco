import { formatBySpec, parseFormatSpec } from '../../viz/seriesFormat';
import { formatNumber, toNumber } from '../../viz/format';

/**
 * A value in a format text of the shared vocabulary (viz/seriesFormat:
 * integer, decimal:2, percent, currency:EUR, duration:ms, compact ...). Without
 * a readable format: thousands separators, two decimals when not whole.
 */
export const valueText = (value: unknown, format?: string): string => {
  const plain = () => {
    const n = toNumber(value);
    return n === null ? (value === null || value === undefined || value === '' ? '-' : String(value)) : formatNumber(n, Number.isInteger(n) ? 0 : 2);
  };
  return formatBySpec(value, parseFormatSpec(format), plain);
};

export type Agg = 'sum' | 'avg' | 'count' | 'min' | 'max' | 'last';

/** Folds several values of one mark; null when nothing could be counted. */
export const aggregate = (values: number[], count: number, agg: Agg): number | null => {
  if (agg === 'count') return count;
  if (values.length === 0) return null;
  switch (agg) {
    case 'avg': return values.reduce((a, b) => a + b, 0) / values.length;
    case 'min': return Math.min(...values);
    case 'max': return Math.max(...values);
    case 'last': return values[values.length - 1];
    default: return values.reduce((a, b) => a + b, 0);
  }
};

export const aggOf = (raw: unknown, fallback: Agg = 'sum'): Agg => {
  const v = String(raw ?? '').trim();
  return v === 'sum' || v === 'avg' || v === 'count' || v === 'min' || v === 'max' || v === 'last' ? v : fallback;
};
