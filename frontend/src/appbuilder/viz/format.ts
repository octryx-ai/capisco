import type React from 'react';
import { uiDateLocale, uiLocale } from '../../utils/intlLocale';

/**
 * Number and date formats for charts: proportional figures for large single values, tabular figures only in aligned
 * columns, and axis ticks on round numbers with separators. Digits, separators, abbreviations and month names all come
 * from Intl in the UI language, so added languages need no code.
 */

/**
 * Compact rendering for key figures: below 10,000 the full number, above it
 * the UI language's own short form (English: 12.9K / 4.2M / 1.3B).
 */
export const formatCompact = (value: any, decimals = 1): string => {
  const n = toNumber(value);
  if (n === null) return '-';
  const abs = Math.abs(n);
  if (abs < 10_000) return formatNumber(n, abs < 10 && !Number.isInteger(n) ? 2 : 0);
  return new Intl.NumberFormat(uiLocale(), { notation: 'compact', compactDisplay: 'short', maximumFractionDigits: decimals }).format(n);
};

/** Number with thousands separators and a fixed number of decimals. */
export const formatNumber = (value: any, decimals = 0): string => {
  const n = toNumber(value);
  if (n === null) return '-';
  return n.toLocaleString(uiLocale(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};

/** A share as a percentage. share=true means the value is already in [0,1]. */
export const formatPercent = (value: any, decimals = 1, share = true, locale = uiLocale()): string => {
  const n = toNumber(value);
  if (n === null) return '-';
  const pct = share ? n * 100 : n;
  return pct.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + '%';
};

/** Signed change, e.g. +12.4%. */
export const formatDelta = (value: any, decimals = 1, asPercent = true): string => {
  const n = toNumber(value);
  if (n === null) return '-';
  const body = asPercent ? formatPercent(n, decimals) : formatNumber(n, decimals);
  return (n > 0 ? '+' : '') + body;
};

export const formatDateTime = (value: any, mode: 'datetime' | 'date' | 'time' | 'timeSeconds' | 'month' = 'datetime'): string => {
  const d = toDate(value);
  if (!d) return '-';
  const locale = uiDateLocale();
  if (mode === 'date') return d.toLocaleDateString(locale);
  if (mode === 'time') return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  if (mode === 'timeSeconds') return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  if (mode === 'month') return d.toLocaleDateString(locale, { year: 'numeric', month: 'short' });
  return d.toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
};

/**
 * Bring axis ticks onto round steps. Returns the tick values for a range, so
 * that the axis shows 0 / 1,000 / 2,000 instead of 0 / 937 / 1,874.
 */
export const niceTicks = (min: number, max: number, count = 5): number[] => {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) return [min];
  const span = max - min;
  const rawStep = span / Math.max(1, count - 1);
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const candidates = [1, 2, 2.5, 5, 10].map((m) => m * magnitude);
  const step = candidates.find((c) => c >= rawStep) ?? candidates[candidates.length - 1];
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.5; v += step) {
    ticks.push(Number(v.toFixed(10)));
  }
  return ticks;
};

/** Axis label: compact, with thousands separators, tabular figures in the style. */
export const axisTick = (value: any): string => {
  const n = toNumber(value);
  if (n === null) return String(value ?? '');
  if (Math.abs(n) >= 10_000) return formatCompact(n, 0);
  return formatNumber(n, Number.isInteger(n) ? 0 : 2);
};

/** Format a value according to the format chosen in the widget. */
export const applyFormat = (
  value: any,
  format?: string,
  decimals = 1
): string => {
  switch ((format || '').toLowerCase()) {
    case 'compact': return formatCompact(value, decimals);
    case 'percent': return formatPercent(value, decimals, true);
    case 'percent_raw': return formatPercent(value, decimals, false);
    case 'delta': return formatDelta(value, decimals);
    case 'integer': return formatNumber(value, 0);
    case 'decimal': return formatNumber(value, decimals);
    case 'date': return formatDateTime(value, 'date');
    case 'datetime': return formatDateTime(value, 'datetime');
    case 'time': return formatDateTime(value, 'time');
    default: {
      const n = toNumber(value);
      return n === null ? String(value ?? '-') : formatNumber(n, Number.isInteger(n) ? 0 : 2);
    }
  }
};

export const toNumber = (value: any): number | null => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const n = Number(String(value).replace(/'/g, '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

export const toDate = (value: any): Date | null => {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    const d = new Date(value < 1e12 ? value * 1000 : value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Style for columns in which numbers have to line up under one another. */
export const tabularNums: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' };
