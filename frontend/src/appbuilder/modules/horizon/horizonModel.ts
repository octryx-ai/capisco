import { toNumber } from '../../viz/format';
import { timeMs } from '../vizkit';

/**
 * Horizon model: many series over one time axis, each folded into a compact band. A value above the
 * baseline is cut into `bands` layers of equal height that are drawn on top of each other with growing
 * intensity; below the baseline the same in the second hue.
 */
export interface HSeries {
  key: string;
  label: string;
  /** raw split value (groups of the click), undefined in wide mode */
  raw: unknown;
  /** value per time index (null = no point) */
  values: (number | null)[];
  max: number;
  last: number | null;
}

export interface HorizonModel {
  times: number[];
  rawTimes: unknown[];
  series: HSeries[];
  skipped: number;
}

export const buildHorizon = (rows: any[], timeField: string, seriesField: string, valueFields: string[]): HorizonModel => {
  const timeIndex = new Map<number, unknown>();
  const acc = new Map<string, { raw: unknown; label: string; at: Map<number, number> }>();
  let skipped = 0;
  const add = (key: string, raw: unknown, label: string, t: number, v: number | null) => {
    const s = acc.get(key) || { raw, label, at: new Map<number, number>() };
    if (v !== null) s.at.set(t, (s.at.get(t) || 0) + v);
    acc.set(key, s);
  };
  rows.forEach(r => {
    const t = timeMs(r?.[timeField]);
    if (t === null) {
      skipped++;
      return;
    }
    if (!timeIndex.has(t)) timeIndex.set(t, r?.[timeField]);
    if (seriesField) {
      const raw = r?.[seriesField];
      const key = raw === null || raw === undefined || raw === '' ? '–' : String(raw);
      add(key, raw, key, t, toNumber(r?.[valueFields[0]]));
    } else {
      valueFields.forEach(f => add(f, undefined, f, t, toNumber(r?.[f])));
    }
  });
  const times = [...timeIndex.keys()].sort((a, b) => a - b);
  const series: HSeries[] = [...acc.entries()].map(([key, s]) => {
    const values = times.map(t => (s.at.has(t) ? s.at.get(t)! : null));
    const finite = values.filter((v): v is number => v !== null);
    const lastDefined = [...values].reverse().find(v => v !== null);
    return { key, label: s.label, raw: s.raw, values, max: finite.length ? Math.max(...finite.map(Math.abs)) : 0, last: lastDefined ?? null };
  });
  return { times, rawTimes: times.map(t => timeIndex.get(t)), series, skipped };
};

/** Mean of a series (the 'mean' baseline). */
export const meanOf = (values: (number | null)[]): number => {
  const f = values.filter((v): v is number => v !== null);
  return f.length ? f.reduce((a, b) => a + b, 0) / f.length : 0;
};

/**
 * The SVG area of one horizon layer: each point's part of the value in layer k (0..bands-1) of size `step`, drawn up
 * from the row bottom; sign +1 takes values above the baseline, -1 those below as magnitude. Gaps (null) close the
 * area.
 */
export const layerPath = (xs: number[], values: (number | null)[], base: number, step: number, k: number, sign: 1 | -1, h: number): string => {
  if (step <= 0) return '';
  let d = '';
  let run: Array<[number, number]> = [];
  const flush = () => {
    if (run.length > 0 && run.some(([, y]) => y > 0)) {
      d +=
        `M${run[0][0].toFixed(1)},${h}` +
        run.map(([x, y]) => `L${x.toFixed(1)},${(h - y).toFixed(1)}`).join('') +
        `L${run[run.length - 1][0].toFixed(1)},${h}Z`;
    }
    run = [];
  };
  values.forEach((v, i) => {
    if (v === null) {
      flush();
      return;
    }
    const m = sign * (v - base);
    const part = Math.max(0, Math.min(step, m - k * step)) / step;
    run.push([xs[i], part * h]);
  });
  flush();
  return d;
};

/** Font size and middle of a row's labels: they stay inside the row's band, so the next band is never struck through. */
export const rowLabelMetrics = (rowH: number, largest: number): { fontSize: number; y: number } => {
  const band = Math.max(1, rowH - 1);
  return { fontSize: Math.max(7, Math.min(largest, Math.floor(band * 0.7))), y: band / 2 };
};
