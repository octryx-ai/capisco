import { stableSlot } from '../../viz/stableColors';
import type { Series, Threshold } from './TimeSeriesChart';

export interface SeriesFields { time: string; series: string; value: string }

/** The page's scope for stable colours: the same series name gets the same colour in every chart of the page. */
const scope = () => `tel-${(typeof window !== 'undefined' && (window as any).appBuilderPageId) || 'page'}`;

export const colorOf = (name: string, palette: string[]): string =>
  palette[stableSlot(scope(), name, palette.length)] || palette[0];

/** Rows in long format (time, series, value) as series with one point per bucket, plus the sorted buckets. */
export const toSeries = (rows: Record<string, any>[], f: SeriesFields, palette: string[]): { series: Series[]; times: number[] } => {
  const by = new Map<string, Map<number, number>>();
  const times = new Set<number>();
  rows.forEach((r) => {
    const t = typeof r[f.time] === 'number' ? r[f.time] : Date.parse(String(r[f.time]));
    const v = Number(r[f.value]);
    if (!Number.isFinite(t) || !Number.isFinite(v)) return;
    const name = String(r[f.series] ?? '') || f.value;
    if (!by.has(name)) by.set(name, new Map());
    const points = by.get(name)!;
    points.set(t, (points.get(t) || 0) + v);
    times.add(t);
  });
  const series = [...by.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([name, points]) => ({ key: name, label: name, color: colorOf(name, palette), points }));
  return { series, times: [...times].sort((a, b) => a - b) };
};

export interface Stats { min: number; avg: number; max: number; last: number; sum: number }

export const statsOf = (points: Map<number, number>): Stats | null => {
  if (!points.size) return null;
  const ordered = [...points.entries()].sort(([a], [b]) => a - b).map(([, v]) => v);
  const sum = ordered.reduce((s, v) => s + v, 0);
  return { min: Math.min(...ordered), max: Math.max(...ordered), avg: sum / ordered.length, last: ordered[ordered.length - 1], sum };
};

export type Reduce = keyof Stats;

/** One number for a stat tile: the series reduced, then summed (sum, last) or combined (avg, min, max) across series. */
export const reduceAll = (series: Series[], reduce: Reduce): number | null => {
  const merged = new Map<number, number>();
  series.forEach((s) => s.points.forEach((v, t) => merged.set(t, (merged.get(t) || 0) + v)));
  const st = statsOf(merged);
  return st ? st[reduce] : null;
};

/** "80:warning, 95:critical" -> thresholds; anything unreadable is left out. */
export const parseThresholds = (text: unknown): Threshold[] =>
  String(text || '').split(',').map((part) => part.trim().split(':')).flatMap(([v, tone]) => {
    const value = Number(v);
    if (!Number.isFinite(value) || !v?.trim()) return [];
    return [{ value, tone: tone?.trim() === 'critical' ? 'critical' as const : 'warning' as const }];
  });

/** The tone a value reaches: the highest threshold at or below it. */
export const toneOf = (value: number | null, thresholds: Threshold[]): 'ok' | 'warning' | 'critical' => {
  if (value === null) return 'ok';
  const hit = thresholds.filter((th) => value >= th.value).sort((a, b) => b.value - a.value)[0];
  return hit ? hit.tone : 'ok';
};

/** Legend clicks as in common monitoring tools: a click shows only that series (again: all), Ctrl/Cmd toggles one. */
export const legendClick = (hidden: Set<string>, all: string[], key: string, toggle: boolean): Set<string> => {
  if (toggle) {
    const next = new Set(hidden);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  }
  const onlyThis = hidden.size === all.length - 1 && !hidden.has(key);
  return onlyThis ? new Set() : new Set(all.filter((k) => k !== key));
};

/** A step that gives about one bucket per `px` pixels of the chart, on a round value ("30s", "5m", "1h"). */
export const stepFor = (from: number, to: number, width: number, px = 8): string => {
  const want = Math.max(10, Math.floor(width / px));
  const seconds = Math.max(1, (to - from) / 1000 / want);
  const s = [10, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400].find((c) => c >= seconds) || 86400;
  return s % 3600 === 0 ? `${s / 3600}h` : s % 60 === 0 ? `${s / 60}m` : `${s}s`;
};

/** "30s", "5m", "1h", "1d" in milliseconds (one minute for anything else). */
export const stepMillis = (step: string): number => {
  const m = /^(\d+)([smhd])$/.exec(step);
  return m ? Number(m[1]) * ({ s: 1000, m: 60000, h: 3600000, d: 86400000 } as Record<string, number>)[m[2]] : 60000;
};
