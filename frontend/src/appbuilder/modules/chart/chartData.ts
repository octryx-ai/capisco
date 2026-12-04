import { niceTicks, toNumber } from '../../viz';
import type { BandDef, EventSource, Tone, XSort } from './chartOptions';
import { BAND_HIGH_SUFFIX, BAND_LOW_SUFFIX } from './chartOptions';

/**
 * Data preparation of the chart widget that does not draw anything: sort,
 * band discovery, axis domains, event placement. Pure functions; the
 * component only calls them when the matching option is set.
 */

/** Separator of pivoted extra fields in long format: `<series>\u001f<field>`. */
export const LONG_SEP = '\u001f';

const ISO_LIKE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

/** Milliseconds of a time-like x value; null for anything else (categories). */
export const timeOf = (v: unknown): number | null => {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.getTime();
  if (typeof v !== 'string' || !ISO_LIKE.test(v.trim())) return null;
  const text = v.trim().replace(' ', 'T');
  const t = Date.parse(text.length === 10 ? `${text}T00:00:00` : text);
  return Number.isNaN(t) ? null : t;
};

const compareX = (a: unknown, b: unknown): number => {
  const na = typeof a === 'number' ? a : null, nb = typeof b === 'number' ? b : null;
  if (na !== null && nb !== null) return na - nb;
  const ta = timeOf(a), tb = timeOf(b);
  if (ta !== null && tb !== null) return ta - tb;
  const numericText = (v: unknown) => typeof v === 'string' && /^[-+]?\d+(?:[.,]\d+)?$/.test(v.trim());
  const sa = toNumber(a), sb = toNumber(b);
  if (sa !== null && sb !== null && (typeof a === 'number' || numericText(a)) && (typeof b === 'number' || numericText(b))) return sa - sb;
  return String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true, sensitivity: 'base' });
};

/** Rows in the chosen x order. '' = as delivered (the query's ORDER BY). */
export const sortRows = <T extends Record<string, any>>(rows: T[], xKey: string, seriesKeys: string[], mode: XSort): T[] => {
  if (!mode || rows.length < 2) return rows;
  const total = (r: T) => seriesKeys.reduce((s, k) => s + (toNumber(r?.[k]) ?? 0), 0);
  const copy = [...rows];
  switch (mode) {
    case 'asc': return copy.sort((a, b) => compareX(a?.[xKey], b?.[xKey]));
    case 'desc': return copy.sort((a, b) => compareX(b?.[xKey], a?.[xKey]));
    case 'valueAsc': return copy.sort((a, b) => total(a) - total(b));
    case 'valueDesc': return copy.sort((a, b) => total(b) - total(a));
    default: return rows;
  }
};

/**
 * Bands of a chart page query (analysis.band): for every series whose `<metric>__band_lo` and
 * `<metric>__band_hi` columns arrived. Wide format: the series key is the metric.
 */
export const autoBands = (rows: Record<string, any>[], seriesKeys: string[], longValueField?: string): BandDef[] => {
  if (rows.length === 0) return [];
  const has = (key: string) => rows.some((r) => r && r[key] !== undefined && r[key] !== null);
  return seriesKeys.flatMap((k): BandDef[] => {
    const low = longValueField ? `${k}${LONG_SEP}${longValueField}${BAND_LOW_SUFFIX}` : `${k}${BAND_LOW_SUFFIX}`;
    const high = longValueField ? `${k}${LONG_SEP}${longValueField}${BAND_HIGH_SUFFIX}` : `${k}${BAND_HIGH_SUFFIX}`;
    return has(low) && has(high) ? [{ low, high, series: k }] : [];
  });
};

/** [low, high] of a band at one row, or null where an edge is missing. */
export const bandValue = (row: Record<string, any>, band: BandDef): [number, number] | null => {
  const lo = toNumber(row?.[band.low]);
  const hi = toNumber(row?.[band.high]);
  if (lo === null || hi === null) return null;
  return lo <= hi ? [lo, hi] : [hi, lo];
};

export interface AxisScale {
  ticks?: number[];
  domain?: [number, number];
  scale?: 'log';
  allowDataOverflow?: boolean;
  /** the axis carries shares 0..1 (100 % stack) */
  share?: boolean;
  hide?: boolean;
}

/**
 * Ticks and domain of a value axis.
 *
 * Without bounds, log or stack mode this is EXACTLY the computation the chart
 * always did (0 included, round steps, null when the values are all equal) -
 * existing tiles keep their axis.
 */
export const axisScale = (
  values: number[],
  o: { scale?: 'linear' | 'log'; min?: number; max?: number; stack?: 'none' | 'normal' | 'expand' | 'stream' }
): AxisScale | null => {
  if (o.stack === 'expand') return { ticks: [0, 0.25, 0.5, 0.75, 1], domain: [0, 1], share: true };
  if (o.stack === 'stream') return { hide: true };
  if (o.scale === 'log') {
    const pos = values.filter((v) => v > 0);
    if (pos.length === 0 && o.min === undefined) return null;
    const lo = o.min !== undefined && o.min > 0 ? o.min : Math.pow(10, Math.floor(Math.log10(Math.min(...pos))));
    const hi = o.max !== undefined && o.max > lo ? o.max : Math.pow(10, Math.ceil(Math.log10(Math.max(...pos, lo * 10))));
    const ticks: number[] = [];
    for (let e = Math.ceil(Math.log10(lo)); e <= Math.floor(Math.log10(hi)); e++) ticks.push(Number(Math.pow(10, e).toPrecision(12)));
    return { ticks: ticks.length ? ticks : undefined, domain: [lo, hi], scale: 'log', allowDataOverflow: true };
  }
  const bounded = o.min !== undefined || o.max !== undefined;
  if (values.length === 0 && !bounded) return null;
  const lo = o.min ?? Math.min(0, ...values);
  const hi = o.max ?? Math.max(...values);
  if (!bounded) {
    if (lo === hi) return null;
    const ticks = niceTicks(lo, hi, 5);
    return { ticks, domain: [ticks[0], ticks[ticks.length - 1]] };
  }
  if (!(hi > lo)) return null;
  const nice = niceTicks(lo, hi, 5);
  const ticks = nice.filter((t) => t >= lo - 1e-9 && t <= hi + 1e-9);
  return {
    ticks: ticks.length >= 2 ? ticks : undefined,
    // an explicit bound is kept exactly; the open end goes to the next round step
    domain: [o.min ?? nice[0], o.max ?? nice[nice.length - 1]],
    allowDataOverflow: true
  };
};

/** On a log axis a value <= 0 cannot be drawn: it becomes a gap, counted for the note. */
export const forLogAxis = (rows: Record<string, any>[], keys: string[]): { rows: Record<string, any>[]; dropped: number } => {
  let dropped = 0;
  const out = rows.map((r) => {
    let copy: Record<string, any> | null = null;
    keys.forEach((k) => {
      const n = toNumber(r?.[k]);
      if (n !== null && n <= 0) {
        copy = copy || { ...r };
        copy[k] = null;
        dropped++;
      }
    });
    return copy || r;
  });
  return { rows: out, dropped };
};

/** The x category an event belongs to. Text categories: exact match. */
export const snapToCategory = (categories: unknown[], value: unknown): unknown | undefined => {
  if (categories.length === 0 || value === null || value === undefined || value === '') return undefined;
  const exact = categories.find((c) => String(c) === String(value));
  if (exact !== undefined) return exact;
  const t = timeOf(value) ?? (typeof value === 'number' ? value : null);
  if (t === null) return undefined;
  const times = categories.map((c) => timeOf(c) ?? (typeof c === 'number' ? c : null));
  if (times.some((x) => x === null)) return undefined;
  const ts = times as number[];
  let at = -1;
  for (let i = 0; i < ts.length; i++) if (ts[i] <= t) at = i;
  if (at < 0) return undefined;
  if (at === ts.length - 1 && ts.length > 1) {
    const width = ts[ts.length - 1] - ts[ts.length - 2];
    if (t - ts[at] >= width) return undefined;
  }
  return categories[at];
};

export interface EventMark {
  x: unknown;
  /** set for a time window (event with an end) */
  x2?: unknown;
  labels: string[];
  tone: Tone;
}

const TONE_ORDER: Tone[] = ['critical', 'warning', 'good', 'neutral'];
const toneOf = (v: unknown): Tone => {
  const s = String(v ?? '').toLowerCase();
  if (s === 'critical' || s === 'error' || s === 'danger') return 'critical';
  if (s === 'warning' || s === 'warn') return 'warning';
  if (s === 'good' || s === 'ok' || s === 'success') return 'good';
  return 'neutral';
};

/**
 * Markers on the x axis: from a second query (EventSource) and/or from a column of the chart rows. Several
 * events in one bucket become one marker with all labels (the most severe tone wins).
 */
export const eventMarks = (
  categories: unknown[],
  xKey: string,
  chartRows: Record<string, any>[],
  eventColumn: string,
  source: EventSource | null,
  sourceRows: Record<string, any>[]
): { marks: EventMark[]; outside: number } => {
  const points = new Map<string, EventMark>();
  const windows: EventMark[] = [];
  let outside = 0;
  const add = (x: unknown, label: string, tone: Tone) => {
    const key = String(x);
    const m = points.get(key);
    if (m) {
      if (label && !m.labels.includes(label)) m.labels.push(label);
      if (TONE_ORDER.indexOf(tone) < TONE_ORDER.indexOf(m.tone)) m.tone = tone;
    } else points.set(key, { x, labels: label ? [label] : [], tone });
  };
  if (eventColumn) {
    chartRows.forEach((r) => {
      const v = r?.[eventColumn];
      if (v !== null && v !== undefined && String(v).trim() !== '') add(r[xKey], String(v), 'neutral');
    });
  }
  if (source) {
    sourceRows.forEach((r) => {
      const label = String(r?.[source.labelField] ?? '').trim();
      const tone = source.toneField ? toneOf(r?.[source.toneField]) : 'neutral';
      const x = snapToCategory(categories, r?.[source.timeField]);
      const endRaw = source.endField ? r?.[source.endField] : undefined;
      if (endRaw !== undefined && endRaw !== null && endRaw !== '') {
        const x2 = snapToCategory(categories, endRaw) ?? (timeOf(endRaw) !== null && timeOf(categories[categories.length - 1]) !== null
          && (timeOf(endRaw) as number) > (timeOf(categories[categories.length - 1]) as number) ? categories[categories.length - 1] : undefined);
        const x1 = x ?? (timeOf(r?.[source.timeField]) !== null && timeOf(categories[0]) !== null
          && (timeOf(r?.[source.timeField]) as number) < (timeOf(categories[0]) as number) ? categories[0] : undefined);
        if (x1 === undefined || x2 === undefined) { outside++; return; }
        windows.push({ x: x1, x2, labels: label ? [label] : [], tone });
        return;
      }
      if (x === undefined) { outside++; return; }
      add(x, label, tone);
    });
  }
  return { marks: [...windows, ...points.values()], outside };
};
