/**
 * Statistics core of the analysis widgets (ROC, confusion matrix), free of React and outside state. The numbers end up
 * in reports, so they are tested individually in __tests__/stats.test.ts.
 */

export interface RocPoint {
  fpr: number;
  tpr: number;
  threshold: number | null;
}

export interface RocCurve {
  points: RocPoint[];
  auc: number;
  positives: number;
  negatives: number;
}

export const EMPTY_ROC: RocCurve = { points: [], auc: NaN, positives: 0, negatives: 0 };

/** Area under the curve by the trapezoid rule; points are sorted by FPR. */
export const trapezoidAuc = (points: RocPoint[]): number => {
  if (points.length < 2) return NaN;
  const sorted = [...points].sort((a, b) => a.fpr - b.fpr || a.tpr - b.tpr);
  let area = 0;
  for (let i = 1; i < sorted.length; i++) {
    area += ((sorted[i].fpr - sorted[i - 1].fpr) * (sorted[i].tpr + sorted[i - 1].tpr)) / 2;
  }
  return area;
};

/**
 * ROC from raw data (score + actual class): sorted by score descending with cumulative TP/FP, collapsing equal scores
 * into one diagonal step (half a point per tie, as in Mann-Whitney U). Without positive or negative cases the AUC is
 * NaN, so the display can mark it instead of inventing 0.5.
 */
export const rocFromRaw = (pairs: { score: number; positive: boolean }[]): RocCurve => {
  const sorted = [...pairs].sort((a, b) => b.score - a.score);
  let positives = 0;
  sorted.forEach((p) => { if (p.positive) positives++; });
  const negatives = sorted.length - positives;
  if (positives === 0 || negatives === 0) {
    return { points: [], auc: NaN, positives, negatives };
  }

  const points: RocPoint[] = [{ fpr: 0, tpr: 0, threshold: null }];
  let tp = 0;
  let fp = 0;
  let i = 0;
  while (i < sorted.length) {
    const score = sorted[i].score;
    while (i < sorted.length && sorted[i].score === score) {
      if (sorted[i].positive) tp++; else fp++;
      i++;
    }
    points.push({ fpr: fp / negatives, tpr: tp / positives, threshold: score });
  }
  return { points, auc: trapezoidAuc(points), positives, negatives };
};

/** Take over pre-computed curve points: only limit and sort them. */
export const rocFromPoints = (
  raw: { fpr: number | null; tpr: number | null; threshold?: number | null }[]
): RocCurve => {
  const points: RocPoint[] = [];
  raw.forEach((r) => {
    if (r.fpr === null || r.tpr === null) return;
    points.push({
      fpr: Math.max(0, Math.min(1, r.fpr)),
      tpr: Math.max(0, Math.min(1, r.tpr)),
      threshold: r.threshold ?? null
    });
  });
  points.sort((a, b) => a.fpr - b.fpr || a.tpr - b.tpr);
  if (points.length === 0) return EMPTY_ROC;
  return { points, auc: trapezoidAuc(points), positives: 0, negatives: 0 };
};

/**
 * Thin out evenly by rank; the first and last points are preserved so that the
 * curve still runs from (0,0) to (1,1).
 */
export const thinRocPoints = (points: RocPoint[], max: number): RocPoint[] => {
  if (max < 2 || points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  const out: RocPoint[] = [];
  for (let k = 0; k < max; k++) out.push(points[Math.round(k * step)]);
  out[0] = points[0];
  out[out.length - 1] = points[points.length - 1];
  return out;
};

/** Point with the largest Youden index (TPR - FPR) - the usual optimum. */
export const youdenOptimum = (points: RocPoint[]): RocPoint | null => {
  let best: RocPoint | null = null;
  let bestValue = -Infinity;
  points.forEach((p) => {
    const j = p.tpr - p.fpr;
    if (j > bestValue) {
      bestValue = j;
      best = p;
    }
  });
  return best;
};

// ------------------------------------------------------------------ Konfusion

export interface Counts {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
}

export interface ConfusionMetrics {
  precision: number | null;
  recall: number | null;
  specificity: number | null;
  f1: number | null;
  accuracy: number | null;
  total: number;
}

export const ZERO_COUNTS: Counts = { tp: 0, fp: 0, fn: 0, tn: 0 };

/**
 * Compares the actual class with the configured positive value. Compares
 * leniently, because databases may return 1, '1', true or 'Y'.
 */
export const isPositiveLabel = (value: any, positiveValue: any): boolean => {
  if (value === null || value === undefined) return false;
  if (typeof value === 'boolean') {
    return value === (positiveValue === true || String(positiveValue) === '1' || String(positiveValue).toLowerCase() === 'true');
  }
  const a = String(value).trim().toLowerCase();
  const b = String(positiveValue).trim().toLowerCase();
  if (a === b) return true;
  // Numeric comparison, because Postgres returns NUMERIC as "1.0" while the
  // configured positive value is usually "1".
  const na = Number(a.replace(',', '.'));
  const nb = Number(b.replace(',', '.'));
  return Number.isFinite(na) && Number.isFinite(nb) && na === nb;
};

/** Counts TP/FP/FN/TN at a threshold: predicted positive when score >= threshold. */
export const countAtThreshold = (
  pairs: { score: number | null; positive: boolean }[],
  threshold: number
): Counts => {
  const acc: Counts = { tp: 0, fp: 0, fn: 0, tn: 0 };
  pairs.forEach((p) => {
    if (p.score === null) return;
    const predicted = p.score >= threshold;
    if (p.positive && predicted) acc.tp++;
    else if (!p.positive && predicted) acc.fp++;
    else if (p.positive && !predicted) acc.fn++;
    else acc.tn++;
  });
  return acc;
};

/**
 * Confusion matrix metrics. Undefined quantities return null (not 0 %) - an
 * empty denominator is not a zero but a missing statement.
 */
export const confusionMetrics = (counts: Counts): ConfusionMetrics => {
  const { tp, fp, fn, tn } = counts;
  const total = tp + fp + fn + tn;
  const precision = tp + fp > 0 ? tp / (tp + fp) : null;
  const recall = tp + fn > 0 ? tp / (tp + fn) : null;
  const specificity = tn + fp > 0 ? tn / (tn + fp) : null;
  const f1 = precision !== null && recall !== null && precision + recall > 0
    ? (2 * precision * recall) / (precision + recall)
    : null;
  const accuracy = total > 0 ? (tp + tn) / total : null;
  return { precision, recall, specificity, f1, accuracy, total };
};

// ------------------------------------------------------------------ Score bands

export interface ScoreBand {
  from: number;
  to: number;
  label: string;
  positives: number;
  negatives: number;
  total: number;
  rate: number | null;
  /** Non-positives per positive case (1:N). null when there are no positives. */
  ratio: number | null;
  shareOfTotal: number;
}

/**
 * Distribution of a score into equally wide bands.
 * The topmost band includes the upper bound, so that a score of exactly 100
 * does not fall out of the table.
 */
export const scoreBands = (
  rows: { score: number | null; positive: boolean; weight?: number }[],
  options: { bandSize?: number; min?: number; max?: number } = {}
): ScoreBand[] => {
  const bandSize = options.bandSize && options.bandSize > 0 ? options.bandSize : 5;
  const min = options.min ?? 0;
  const max = options.max ?? 100;
  const count = Math.max(1, Math.ceil((max - min) / bandSize));

  const bands: ScoreBand[] = Array.from({ length: count }, (_, i) => {
    const from = min + i * bandSize;
    const to = Math.min(max, from + bandSize);
    return {
      from, to,
      label: `${from}-${to}`,
      positives: 0, negatives: 0, total: 0,
      rate: null, ratio: null, shareOfTotal: 0
    };
  });

  let grandTotal = 0;
  rows.forEach((r) => {
    if (r.score === null || !Number.isFinite(r.score)) return;
    const clamped = Math.max(min, Math.min(max, r.score));
    let idx = Math.floor((clamped - min) / bandSize);
    if (idx >= count) idx = count - 1; // the upper bound belongs to the last band
    const weight = r.weight === undefined || r.weight === null ? 1 : r.weight;
    if (!Number.isFinite(weight)) return;
    const band = bands[idx];
    if (r.positive) band.positives += weight; else band.negatives += weight;
    band.total += weight;
    grandTotal += weight;
  });

  bands.forEach((b) => {
    b.rate = b.total > 0 ? b.positives / b.total : null;
    b.ratio = b.positives > 0 ? b.negatives / b.positives : null;
    b.shareOfTotal = grandTotal > 0 ? b.total / grandTotal : 0;
  });

  return bands;
};

// ------------------------------------------------------------------ Boxplot

export interface BoxplotStats {
  /** Number of valid values. */
  n: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  /** Whiskers after Tukey: last value within 1.5 * IQR around the box. */
  whiskerLow: number;
  whiskerHigh: number;
  /** Values outside the whiskers. */
  outliers: number[];
}

/** Linear interpolation between ranks (type-7 quantile, as in R/NumPy). */
export const quantile = (sortedValues: number[], q: number): number => {
  const n = sortedValues.length;
  if (n === 0) return NaN;
  if (n === 1) return sortedValues[0];
  const pos = (n - 1) * q;
  const lower = Math.floor(pos);
  const upper = Math.ceil(pos);
  if (lower === upper) return sortedValues[lower];
  return sortedValues[lower] + (pos - lower) * (sortedValues[upper] - sortedValues[lower]);
};

/**
 * Boxplot statistics after Tukey: box = Q1..Q3, whisker = last data point
 * within 1.5 * IQR, everything outside is an outlier. Non-numeric values are
 * ignored; without valid values null is returned so that the display can mark
 * it as such.
 */
export const boxplotStats = (values: Array<number | string | null | undefined>): BoxplotStats | null => {
  const nums = values
    .map((v) => (typeof v === 'string' ? Number(v) : v))
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (nums.length === 0) return null;

  const q1 = quantile(nums, 0.25);
  const median = quantile(nums, 0.5);
  const q3 = quantile(nums, 0.75);
  const iqr = q3 - q1;
  const lowFence = q1 - 1.5 * iqr;
  const highFence = q3 + 1.5 * iqr;

  let whiskerLow = q1;
  let whiskerHigh = q3;
  const outliers: number[] = [];
  nums.forEach((v) => {
    if (v < lowFence || v > highFence) {
      outliers.push(v);
    }
  });
  for (const v of nums) {
    if (v >= lowFence) { whiskerLow = v; break; }
  }
  for (let i = nums.length - 1; i >= 0; i--) {
    if (nums[i] <= highFence) { whiskerHigh = nums[i]; break; }
  }

  return {
    n: nums.length,
    min: nums[0],
    q1,
    median,
    q3,
    max: nums[nums.length - 1],
    whiskerLow,
    whiskerHigh,
    outliers
  };
};
