import { toNumber } from '../../viz/format';
import { niceTicks } from '../../viz/format';

/**
 * Bullet model: one row per label with the actual value, an optional target and qualitative ranges (upper
 * bounds, e.g. 50 / 80 / 100 = poor / fair / good). Ranges come from columns of the row or from a fixed
 * list.
 */
export interface Bullet {
  key: string;
  raw: unknown;
  label: string;
  actual: number | null;
  target: number | null;
  /** ascending upper bounds of the qualitative ranges */
  ranges: number[];
  /** end of the scale */
  max: number;
  min: number;
}

export const parseRanges = (raw: unknown): number[] =>
  String(raw ?? '').split(/[,;\s]+/).map(s => toNumber(s)).filter((n): n is number => n !== null).sort((a, b) => a - b);

export interface BulletInput {
  labelField: string;
  valueField: string;
  targetField?: string;
  rangeFields?: string[];
  ranges?: number[];
  maxField?: string;
  /** label when there is no label column (one row) */
  fallbackLabel: string;
}

export const buildBullets = (rows: any[], i: BulletInput): Bullet[] => rows.map((r, idx) => {
  const actual = toNumber(r?.[i.valueField]);
  const target = i.targetField ? toNumber(r?.[i.targetField]) : null;
  const fromCols = (i.rangeFields || []).map(f => toNumber(r?.[f])).filter((n): n is number => n !== null);
  const ranges = (fromCols.length ? fromCols : i.ranges || []).slice().sort((a, b) => a - b);
  const explicitMax = i.maxField ? toNumber(r?.[i.maxField]) : null;
  const values = [actual, target, ...ranges, explicitMax].filter((n): n is number => n !== null);
  const top = explicitMax ?? (values.length ? Math.max(...values) : 1);
  const min = Math.min(0, ...values);
  const raw = i.labelField ? r?.[i.labelField] : null;
  const label = i.labelField ? (raw === null || raw === undefined || raw === '' ? '–' : String(raw)) : i.fallbackLabel;
  return { key: `${idx}\u0001${label}`, raw, label, actual, target, ranges, max: top > min ? top : min + 1, min };
});

/** One scale over all rows (shared), with round ticks. */
export const sharedDomain = (bullets: Bullet[]): { min: number; max: number; ticks: number[] } => {
  const min = Math.min(0, ...bullets.map(b => b.min));
  const max = Math.max(...bullets.map(b => b.max), min + 1);
  const ticks = niceTicks(min, max, 5);
  // the axis ends on a round tick at or above the largest value
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 0;
  if (step > 0 && ticks[ticks.length - 1] < max) ticks.push(Number((ticks[ticks.length - 1] + step).toFixed(10)));
  return { min, max: Math.max(max, ticks[ticks.length - 1] ?? max), ticks };
};

/** Achievement of the target (0.1 = 10 % above), null without a target. */
export const versusTarget = (b: Bullet): number | null =>
  b.actual === null || b.target === null || b.target === 0 ? null : (b.actual - b.target) / Math.abs(b.target);
