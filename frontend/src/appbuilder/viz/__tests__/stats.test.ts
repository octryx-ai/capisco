import {
  confusionMetrics,
  countAtThreshold,
  isPositiveLabel,
  rocFromPoints,
  rocFromRaw,
  scoreBands,
  thinRocPoints,
  trapezoidAuc,
  youdenOptimum
} from '../stats';

/** Shorthand for a score/class pair. */
const p = (score: number, positive: boolean) => ({ score, positive });

describe('ROC and AUC', () => {
  it('perfect separation gives AUC 1', () => {
    const curve = rocFromRaw([p(0.9, true), p(0.8, true), p(0.2, false), p(0.1, false)]);
    expect(curve.auc).toBeCloseTo(1, 10);
    expect(curve.positives).toBe(2);
    expect(curve.negatives).toBe(2);
  });

  it('reversed separation gives AUC 0', () => {
    const curve = rocFromRaw([p(0.9, false), p(0.8, false), p(0.2, true), p(0.1, true)]);
    expect(curve.auc).toBeCloseTo(0, 10);
  });

  it('all-equal scores give AUC 0.5 - ties count half', () => {
    const curve = rocFromRaw([p(0.5, true), p(0.5, false), p(0.5, true), p(0.5, false)]);
    expect(curve.auc).toBeCloseTo(0.5, 10);
    // A group of ties produces exactly one step in addition to the origin
    expect(curve.points).toHaveLength(2);
  });

  it('matches the Mann-Whitney measure (share of correctly ordered pairs)', () => {
    // Positives {3, 1}, negatives {2}: 3>2 counts, 1>2 does not -> 0.5
    const curve = rocFromRaw([p(3, true), p(2, false), p(1, true)]);
    expect(curve.auc).toBeCloseTo(0.5, 10);

    // Positives {5,4}, negatives {3,2}: all four pairs correct -> 1.0
    expect(rocFromRaw([p(5, true), p(4, true), p(3, false), p(2, false)]).auc).toBeCloseTo(1, 10);

    // Positives {4,2}, negatives {3,1}: 4>3, 4>1, 2>1 correct, 2>3 wrong -> 0.75
    expect(rocFromRaw([p(4, true), p(3, false), p(2, true), p(1, false)]).auc).toBeCloseTo(0.75, 10);
  });

  it('scores a tie between positive and negative as half a point', () => {
    // Positives {2}, negatives {2}: tie -> 0.5
    expect(rocFromRaw([p(2, true), p(2, false)]).auc).toBeCloseTo(0.5, 10);
    // Positives {3, 2}, negatives {2}: 3>2 correct, 2=2 half -> (1 + 0.5)/2 = 0.75
    expect(rocFromRaw([p(3, true), p(2, true), p(2, false)]).auc).toBeCloseTo(0.75, 10);
  });

  it('curve runs from (0,0) to (1,1)', () => {
    const curve = rocFromRaw([p(9, true), p(7, false), p(5, true), p(3, false), p(1, false)]);
    expect(curve.points[0]).toEqual({ fpr: 0, tpr: 0, threshold: null });
    const last = curve.points[curve.points.length - 1];
    expect(last.fpr).toBeCloseTo(1, 10);
    expect(last.tpr).toBeCloseTo(1, 10);
  });

  it('without positive or without negative cases the AUC is undefined', () => {
    expect(rocFromRaw([p(1, true), p(2, true)]).auc).toBeNaN();
    expect(rocFromRaw([p(1, false), p(2, false)]).auc).toBeNaN();
    expect(rocFromRaw([]).auc).toBeNaN();
  });

  it('the trapezoid rule computes the area regardless of the point order', () => {
    const points = [
      { fpr: 1, tpr: 1, threshold: null },
      { fpr: 0, tpr: 0, threshold: null },
      { fpr: 0.5, tpr: 1, threshold: null }
    ];
    // Area: (0->0.5) trapezoid (0+1)/2*0.5 = 0.25 plus (0.5->1) (1+1)/2*0.5 = 0.5
    expect(trapezoidAuc(points)).toBeCloseTo(0.75, 10);
  });

  it('precomputed points are capped and sorted', () => {
    const curve = rocFromPoints([
      { fpr: 1.4, tpr: 1.2, threshold: 0.1 },
      { fpr: -0.3, tpr: -0.2, threshold: 0.9 },
      { fpr: 0.5, tpr: 0.8, threshold: 0.5 }
    ]);
    expect(curve.points.map((q) => q.fpr)).toEqual([0, 0.5, 1]);
    expect(curve.points.map((q) => q.tpr)).toEqual([0, 0.8, 1]);
  });

  it('thinning preserves the count, the start and the end', () => {
    const points = Array.from({ length: 501 }, (_, i) => ({ fpr: i / 500, tpr: i / 500, threshold: null }));
    const thinned = thinRocPoints(points, 50);
    expect(thinned).toHaveLength(50);
    expect(thinned[0]).toEqual(points[0]);
    expect(thinned[49]).toEqual(points[500]);
    // Fewer points than the limit are left untouched
    expect(thinRocPoints(points.slice(0, 10), 50)).toHaveLength(10);
  });

  it('finds the Youden optimal point', () => {
    const best = youdenOptimum([
      { fpr: 0, tpr: 0, threshold: null },
      { fpr: 0.1, tpr: 0.7, threshold: 0.8 },
      { fpr: 0.4, tpr: 0.9, threshold: 0.4 },
      { fpr: 1, tpr: 1, threshold: 0 }
    ]);
    expect(best?.threshold).toBe(0.8); // 0.7-0.1 = 0.6 is the largest distance
  });
});

describe('confusion matrix', () => {
  const pairs = [
    { score: 0.9, positive: true },   // TP
    { score: 0.8, positive: false },  // FP
    { score: 0.6, positive: true },   // TP
    { score: 0.4, positive: true },   // FN
    { score: 0.2, positive: false },  // TN
    { score: 0.1, positive: false }   // TN
  ];

  it('counts at the threshold with score >= threshold', () => {
    expect(countAtThreshold(pairs, 0.5)).toEqual({ tp: 2, fp: 1, fn: 1, tn: 2 });
    // Values exactly on the threshold count as predicted positive
    expect(countAtThreshold([{ score: 0.5, positive: true }], 0.5)).toEqual({ tp: 1, fp: 0, fn: 0, tn: 0 });
  });

  it('a threshold of 0 predicts everything positive, above the maximum everything negative', () => {
    expect(countAtThreshold(pairs, 0)).toEqual({ tp: 3, fp: 3, fn: 0, tn: 0 });
    expect(countAtThreshold(pairs, 1.1)).toEqual({ tp: 0, fp: 0, fn: 3, tn: 3 });
  });

  it('ignores rows without a score', () => {
    expect(countAtThreshold([{ score: null, positive: true }, { score: 0.9, positive: true }], 0.5))
      .toEqual({ tp: 1, fp: 0, fn: 0, tn: 0 });
  });

  it('computes precision, recall, specificity, F1 and accuracy', () => {
    const m = confusionMetrics({ tp: 2, fp: 1, fn: 1, tn: 2 });
    expect(m.precision).toBeCloseTo(2 / 3, 10);
    expect(m.recall).toBeCloseTo(2 / 3, 10);
    expect(m.specificity).toBeCloseTo(2 / 3, 10);
    expect(m.f1).toBeCloseTo(2 / 3, 10);
    expect(m.accuracy).toBeCloseTo(4 / 6, 10);
    expect(m.total).toBe(6);
  });

  it('returns null instead of 0 percent when a measure is undefined', () => {
    // No positive predictions -> precision undefined
    const m = confusionMetrics({ tp: 0, fp: 0, fn: 3, tn: 5 });
    expect(m.precision).toBeNull();
    expect(m.f1).toBeNull();
    expect(m.recall).toBeCloseTo(0, 10);
    // An empty matrix -> everything undefined
    const empty = confusionMetrics({ tp: 0, fp: 0, fn: 0, tn: 0 });
    expect(empty.accuracy).toBeNull();
    expect(empty.total).toBe(0);
  });

  it('recognises the positive value leniently across types', () => {
    expect(isPositiveLabel(1, 1)).toBe(true);
    expect(isPositiveLabel('1', 1)).toBe(true);
    expect(isPositiveLabel(true, 1)).toBe(true);
    expect(isPositiveLabel('Y', 'y')).toBe(true);
    // Postgres NUMERIC returns "1.0" - has to count as 1
    expect(isPositiveLabel('1.0', 1)).toBe(true);
    expect(isPositiveLabel('1,0', '1')).toBe(true);
    expect(isPositiveLabel(1.0, '1')).toBe(true);
    expect(isPositiveLabel(0, 1)).toBe(false);
    expect(isPositiveLabel('2', 1)).toBe(false);
    expect(isPositiveLabel(null, 1)).toBe(false);
    expect(isPositiveLabel(undefined, 1)).toBe(false);
  });
});

describe('score bands', () => {
  const rows = [
    { score: 0, positive: false },
    { score: 4.9, positive: false },
    { score: 5, positive: false },
    { score: 97, positive: true },
    { score: 99.9, positive: true },
    { score: 100, positive: true },
    { score: 96, positive: false }
  ];

  it('forms bands of five and puts the upper bound in the last band', () => {
    const bands = scoreBands(rows, { bandSize: 5, min: 0, max: 100 });
    expect(bands).toHaveLength(20);
    expect(bands[0].label).toBe('0-5');
    expect(bands[0].total).toBe(2); // 0 and 4.9
    expect(bands[1].total).toBe(1); // 5 belongs to band 5-10
    const last = bands[bands.length - 1];
    expect(last.label).toBe('95-100');
    expect(last.total).toBe(4); // 97, 99.9, 100 and 96
    expect(last.positives).toBe(3);
    expect(last.negatives).toBe(1);
  });

  it('computes the rate, the ratio 1:N and the share of the volume', () => {
    const bands = scoreBands(rows, { bandSize: 5, min: 0, max: 100 });
    const last = bands[bands.length - 1];
    expect(last.rate).toBeCloseTo(3 / 4, 10);
    expect(last.ratio).toBeCloseTo(1 / 3, 10);
    expect(last.shareOfTotal).toBeCloseTo(4 / 7, 10);

    // A band without cases: no rate, no ratio
    expect(bands[5].total).toBe(0);
    expect(bands[5].rate).toBeNull();
    expect(bands[5].ratio).toBeNull();
  });

  it('takes weights into account for rows that are already aggregated', () => {
    const bands = scoreBands(
      [
        { score: 10, positive: true, weight: 5 },
        { score: 10, positive: false, weight: 95 }
      ],
      { bandSize: 5, min: 0, max: 100 }
    );
    const band = bands.find((b) => b.label === '10-15')!;
    expect(band.total).toBe(100);
    expect(band.rate).toBeCloseTo(0.05, 10);
    expect(band.ratio).toBeCloseTo(19, 10);
  });

  it('clamps values outside the range into the edge bands', () => {
    const bands = scoreBands(
      [{ score: -20, positive: false }, { score: 250, positive: true }],
      { bandSize: 5, min: 0, max: 100 }
    );
    expect(bands[0].total).toBe(1);
    expect(bands[bands.length - 1].total).toBe(1);
  });

  it('ignores rows without a score', () => {
    const bands = scoreBands([{ score: null, positive: true }, { score: 50, positive: true }], {});
    expect(bands.reduce((s, b) => s + b.total, 0)).toBe(1);
  });
});

import { boxplotStats, quantile } from '../stats';

describe('box plot statistics (Tukey)', () => {
  test('quartiles by linear interpolation (type 7, as in R/NumPy)', () => {
    expect(quantile([1, 2, 3, 4], 0.25)).toBeCloseTo(1.75);
    expect(quantile([1, 2, 3, 4], 0.5)).toBeCloseTo(2.5);
    expect(quantile([1, 2, 3, 4], 0.75)).toBeCloseTo(3.25);
    expect(quantile([7], 0.5)).toBe(7);
  });

  test('box, whiskers and outliers by 1.5*IQR', () => {
    // 1..9 plus the outlier 100: the IQR fence cuts the 100 off
    const s = boxplotStats([1, 2, 3, 4, 5, 6, 7, 8, 9, 100])!;
    expect(s.n).toBe(10);
    expect(s.median).toBeCloseTo(5.5);
    expect(s.outliers).toEqual([100]);
    expect(s.whiskerHigh).toBe(9);
    expect(s.whiskerLow).toBe(1);
    expect(s.max).toBe(100);
  });

  test('strings from a NUMERIC column are parsed, rubbish is ignored', () => {
    const s = boxplotStats(['1', '2', '3', null, undefined, 'abc' as any])!;
    expect(s.n).toBe(3);
    expect(s.median).toBe(2);
  });

  test('without valid values the result is null, not invented measures', () => {
    expect(boxplotStats([])).toBeNull();
    expect(boxplotStats([null, undefined])).toBeNull();
  });
});
