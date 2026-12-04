import { uiLocale } from '../../../utils/intlLocale';
/** Observed rates are supplied by the source; never complete, interpolate or thin them. */
export interface ObservedPoint {
  fpr: number;
  tpr: number;
  source: Record<string, unknown>;
}
/** key = the raw source value of seriesField (stable identity); label = what the user reads. */
export interface ObservedSeries { key: string; label: string; points: ObservedPoint[] }
export interface ObservedOptions {
  fprField: string; tprField: string; seriesField?: string; pointOrderField?: string;
  seriesLabel?: string; xScale?: string; fprMin?: string; fprMax?: string;
  /** Display name of a series value (e.g. a tenant id -> the tenant's name); default: the value itself. */
  seriesName?: (raw: string) => string;
}
/**
 * Configured FPR ticks (properties.fprTicks: comma or blank separated rates in [0,1], e.g. "0.001,0.003,0.01,0.03"):
 * the valid ones inside the display range, ascending; undefined when none are configured or none fall into the range.
 */
export function fprTicks(value: string | undefined, min: number, max: number, log: boolean): number[] | undefined {
  if (!value || !value.trim()) return undefined;
  const ticks = Array.from(new Set(value.split(/[\s,;]+/).map(rate).filter((v): v is number =>
    v !== null && v >= min && v <= max && (!log || v > 0)))).sort((a, b) => a - b);
  return ticks.length ? ticks : undefined;
}
/** A rate as a short percent tick: as many decimals as the value needs (0.1%, 0.25%, 3%), at most 4. */
export const tickPercent = (v: number, locale = uiLocale()): string =>
  (v * 100).toLocaleString(locale, { minimumFractionDigits: 0, maximumFractionDigits: 4 }) + '%';
export const rate = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
export function observedRoc(rows: Record<string, unknown>[], p: ObservedOptions) {
  const groups = new Map<string, ObservedPoint[]>();
  let unavailable = 0, invalid = 0, omittedZero = 0;
  for (const row of rows) {
    const x = row[p.fprField], y = row[p.tprField];
    const fpr = rate(x), tpr = rate(y);
    if (fpr === null || tpr === null) {
      if ([x, y].some(v => v !== null && v !== undefined && v !== '' && rate(v) === null)) invalid++;
      else unavailable++;
      continue;
    }
    if (fpr < 0 || fpr > 1 || tpr < 0 || tpr > 1) { invalid++; continue; }
    const key = p.seriesField ? String(row[p.seriesField] ?? '—') : p.seriesLabel || 'ROC';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push({ fpr, tpr, source: row });
    if (p.xScale === 'log' && fpr === 0) omittedZero++;
  }
  const nameOf = (key: string) => (p.seriesField && p.seriesName ? p.seriesName(key) || key : key);
  const series: ObservedSeries[] = Array.from(groups, ([key, points]) => ({ key, label: nameOf(key), points: points.sort((a, b) => {
    const orderA = p.pointOrderField ? rate(a.source[p.pointOrderField]) : null;
    const orderB = p.pointOrderField ? rate(b.source[p.pointOrderField]) : null;
    return a.fpr - b.fpr || (orderA !== null && orderB !== null ? orderA - orderB : a.tpr - b.tpr);
  }) })).sort((a, b) => a.label.localeCompare(b.label, uiLocale()));
  const max = rate(p.fprMax) ?? 1;
  const min = rate(p.fprMin) ?? (p.xScale === 'log' ? 0.0001 : 0);
  const configuredBoundsValid = [p.fprMin, p.fprMax].every(v => !v || rate(v) !== null);
  const domainValid = configuredBoundsValid && min >= 0 && max <= 1 && min < max && (p.xScale !== 'log' || min > 0);
  return { series, unavailable, invalid, omittedZero, min, max, domainValid };
}
export interface TooltipField { field: string; label?: string; format?: string }
export function tooltipFields(value: string | undefined): TooltipField[] {
  if (!value) return [];
  try {
    const fields = JSON.parse(value);
    if (!Array.isArray(fields)) return [];
    return fields.filter((f): f is TooltipField => !!f && typeof f.field === 'string');
  } catch { return []; }
}
