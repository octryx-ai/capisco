import { niceTicks } from '../../../viz';
import { autoBands, axisScale, bandValue, eventMarks, forLogAxis, snapToCategory, sortRows, LONG_SEP } from '../chartData';
import { pivotLongFormat } from '../longFormat';

const DAYS = ['2026-10-01T00:00:00', '2026-10-02T00:00:00', '2026-10-03T00:00:00', '2026-10-04T00:00:00'];

describe('axisScale', () => {
  it('without options is exactly the old tick computation (0 included, round steps)', () => {
    const values = [12, 87, 140, 33];
    const ticks = niceTicks(0, 140, 5);
    expect(axisScale(values, {})).toEqual({ ticks, domain: [ticks[0], ticks[ticks.length - 1]] });
    // all equal / nothing: no own ticks, as before
    expect(axisScale([0, 0], {})).toBeNull();
    expect(axisScale([], {})).toBeNull();
  });

  it('keeps explicit bounds exactly and lets the data overflow', () => {
    const s = axisScale([0.1, 0.9, 0.95], { min: 0, max: 1 })!;
    expect(s.domain).toEqual([0, 1]);
    expect(s.allowDataOverflow).toBe(true);
    expect(s.ticks![0]).toBe(0);
    expect(s.ticks![s.ticks!.length - 1]).toBe(1);
  });

  it('log: powers of ten around the positive values', () => {
    const s = axisScale([3, 40, 2500], { scale: 'log' })!;
    expect(s.scale).toBe('log');
    expect(s.domain).toEqual([1, 10000]);
    expect(s.ticks).toEqual([1, 10, 100, 1000, 10000]);
  });

  it('100 % stack reads shares, stream hides the meaningless baseline', () => {
    expect(axisScale([1, 2], { stack: 'expand' })).toMatchObject({ domain: [0, 1], share: true });
    expect(axisScale([1, 2], { stack: 'stream' })).toEqual({ hide: true });
  });
});

describe('sortRows', () => {
  const rows = [{ x: 'b', v: 1 }, { x: 'a', v: 5 }, { x: 'c', v: 3 }];
  it('keeps the delivered order by default', () => {
    expect(sortRows(rows, 'x', ['v'], '')).toBe(rows);
  });
  it('sorts by x and by value', () => {
    expect(sortRows(rows, 'x', ['v'], 'asc').map((r) => r.x)).toEqual(['a', 'b', 'c']);
    expect(sortRows(rows, 'x', ['v'], 'valueDesc').map((r) => r.x)).toEqual(['a', 'c', 'b']);
    expect(sortRows([{ x: '10' }, { x: '9' }], 'x', [], 'asc').map((r) => r.x)).toEqual(['9', '10']);
    expect(sortRows([{ x: DAYS[2] }, { x: DAYS[0] }], 'x', [], 'desc').map((r) => r.x)).toEqual([DAYS[2], DAYS[0]]);
  });
});

describe('bands of a chart query', () => {
  it('wide format: <metric>__band_lo / __band_hi', () => {
    const rows = [{ x: DAYS[0], returns: 5, returns__band_lo: 3, returns__band_hi: 8, other: 1 }];
    expect(autoBands(rows, ['returns', 'other'])).toEqual([{ low: 'returns__band_lo', high: 'returns__band_hi', series: 'returns' }]);
    expect(bandValue(rows[0], { low: 'returns__band_lo', high: 'returns__band_hi' })).toEqual([3, 8]);
    expect(bandValue({ a: 9, b: 2 }, { low: 'a', high: 'b' })).toEqual([2, 9]);
    expect(bandValue({ a: null, b: 2 }, { low: 'a', high: 'b' })).toBeNull();
  });

  it('long format: the edges travel with the pivot per group', () => {
    const long = [
      { day: DAYS[0], tenant: 'A', returns: 5, returns__band_lo: 3, returns__band_hi: 8 },
      { day: DAYS[0], tenant: 'B', returns: 2, returns__band_lo: 1, returns__band_hi: 4 }
    ];
    const { data, series } = pivotLongFormat(long, 'day', 'tenant', 'returns', ['returns__band_lo', 'returns__band_hi']);
    expect(series).toEqual(['A', 'B']);
    expect(data[0][`B${LONG_SEP}returns__band_hi`]).toBe(4);
    expect(autoBands(data, series, 'returns').map((b) => b.series)).toEqual(['A', 'B']);
    // without extras the pivot is the old one
    expect(Object.keys(pivotLongFormat(long, 'day', 'tenant', 'returns').data[0])).toEqual(['day', 'A', 'B']);
  });
});

describe('log axis', () => {
  it('turns values <= 0 into gaps and counts them', () => {
    const { rows, dropped } = forLogAxis([{ a: 0, b: 3 }, { a: 5, b: -1 }], ['a', 'b']);
    expect(rows).toEqual([{ a: null, b: 3 }, { a: 5, b: null }]);
    expect(dropped).toBe(2);
  });
});

describe('event markers', () => {
  it('snap to the bucket of a time axis, exact on a category axis', () => {
    expect(snapToCategory(DAYS, '2026-10-02T13:45:00')).toBe(DAYS[1]);
    expect(snapToCategory(DAYS, '2026-09-30T23:00:00')).toBeUndefined();
    expect(snapToCategory(DAYS, '2026-10-04T23:00:00')).toBe(DAYS[3]);
    expect(snapToCategory(DAYS, '2026-10-05T01:00:00')).toBeUndefined();
    expect(snapToCategory(['a', 'b'], 'b')).toBe('b');
    expect(snapToCategory(['a', 'b'], 'c')).toBeUndefined();
  });

  it('bundles events of one bucket, keeps windows, counts the rest', () => {
    const src = { query: 'ev', timeField: 'time', labelField: 'label', endField: 'end', toneField: 'tone' };
    const { marks, outside } = eventMarks(DAYS, 'day', [], '', src, [
      { time: '2026-10-02T08:00:00', label: 'Deploy', tone: 'good' },
      { time: '2026-10-02T09:00:00', label: 'Rule change', tone: 'critical' },
      { time: '2026-10-03T00:00:00', end: '2026-10-09T00:00:00', label: 'Delay' },
      { time: '2026-11-20T00:00:00', label: 'Later' }
    ]);
    expect(outside).toBe(1);
    expect(marks).toEqual([
      { x: DAYS[2], x2: DAYS[3], labels: ['Delay'], tone: 'neutral' },
      { x: DAYS[1], labels: ['Deploy', 'Rule change'], tone: 'critical' }
    ]);
  });

  it('reads markers from a column of the chart rows', () => {
    const rows = [{ day: DAYS[0], note: '' }, { day: DAYS[1], note: 'Outage' }];
    expect(eventMarks(DAYS, 'day', rows, 'note', null, []).marks).toEqual([{ x: DAYS[1], labels: ['Outage'], tone: 'neutral' }]);
  });
});
