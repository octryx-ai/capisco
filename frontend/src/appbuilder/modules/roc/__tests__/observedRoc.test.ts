import { observedRoc, tooltipFields } from '../observedRoc';
const config = { fprField: 'x', tprField: 'y', seriesField: 'score' };
it('retains equal FPR stages, source counters, zero and native last points without completing or thinning', () => {
  const rows = [
    { score: 'Baseline', x: 0, y: .1, cut: 300, hits: 2 },
    { score: 'Baseline', x: .01, y: .4, cut: 200, hits: 8 },
    { score: 'Baseline', x: .01, y: .6, cut: 150, hits: 12 },
    { score: 'Baseline', x: .02, y: .7, cut: 100, hits: 14 },
    { score: 'Model D', x: .012345671, y: .3 }, { score: 'Model A', x: .012345672, y: .2 },
  ];
  const result = observedRoc(rows, config);
  expect(result.series.map(s => s.points.length)).toEqual([4, 1, 1]);
  expect(result.series[0].points.map(p => [p.fpr, p.tpr, p.source.cut, p.source.hits]))
    .toEqual([[0, .1, 300, 2], [.01, .4, 200, 8], [.01, .6, 150, 12], [.02, .7, 100, 14]]);
  expect(result.series[1].points[0].fpr).not.toBe(result.series[2].points[0].fpr);
  expect(result).not.toHaveProperty('auc');
  expect(result).not.toHaveProperty('best');
});
it('distinguishes unavailable denominators from bad rates rather than interpreting null as zero', () => {
  const result = observedRoc([{ x: null, y: .2 }, { x: .1, y: null }, { x: 0, y: 0 },
    { x: Infinity, y: .2 }, { x: -1, y: .2 }, { x: .5, y: 1.1 }, { x: true, y: .2 }], config);
  expect(result.unavailable).toBe(2);
  expect(result.invalid).toBe(4);
  expect(result.series[0].points).toHaveLength(1);
});
it('keeps zero points in the source table model for log/zoom and accepts a singleton', () => {
  const result = observedRoc([{ x: 0, y: .2 }, { x: .005, y: .4 }, { x: .1, y: .9 }],
    { ...config, xScale: 'log', fprMin: '.001', fprMax: '.01' });
  expect(result.omittedZero).toBe(1);
  expect(result.series[0].points).toHaveLength(3);
  expect(result.domainValid).toBe(true);
  expect(observedRoc([{ x: 0, y: .2 }], config).series[0].points).toHaveLength(1);
  expect(observedRoc([], { ...config, xScale: 'log', fprMin: '0' }).domainValid).toBe(false);
  expect(observedRoc([], { ...config, fprMax: '2' }).domainValid).toBe(false);
});
it('uses explicit point order for duplicate costs without changing source rows', () => {
  const rows = [{ x: .1, y: .7, order: 2 }, { x: .1, y: .3, order: 1 }];
  expect(observedRoc(rows, { ...config, pointOrderField: 'order' }).series[0].points.map(p => p.tpr)).toEqual([.3, .7]);
  expect(rows[0].y).toBe(.7);
});
it('accepts configured tooltip metadata and rejects malformed structures', () => {
  expect(tooltipFields('[{"field":"operator","label":"Operator","format":"string"}]')).toEqual([{ field: 'operator', label: 'Operator', format: 'string' }]);
  expect(tooltipFields('{}')).toEqual([]);
  expect(tooltipFields('not json')).toEqual([]);
});
it('assigns alphabetical color slots like Scatter while preserving all native stages and equal-FPR order', () => {
  const rows = [
    { score: 'Model C', x: .01, y: .6, order: 2, cut: 100 },
    { score: 'Baseline', x: 0, y: .3, order: 0, cut: 300 },
    { score: 'Model C', x: .01, y: .8, order: 1, cut: 200 },
    { score: 'Model A', x: .03, y: .4, order: 0, cut: 90 },
  ];
  const result = observedRoc(rows, { ...config, pointOrderField: 'order' });
  expect(result.series.map(s => s.label)).toEqual(['Baseline', 'Model A', 'Model C']);
  expect(result.series.flatMap(s => s.points)).toHaveLength(rows.length);
  expect(result.series[2].points.map(p => [p.fpr, p.tpr, p.source.cut])).toEqual([[.01, .8, 200], [.01, .6, 100]]);
  expect(result.series[0].points[0].source).toBe(rows[1]);
  expect(result.series[1].points[0].source).toBe(rows[3]);
});
