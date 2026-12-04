import { aggregate } from '../aggregate';

describe('aggregate', () => {
  const rows = [{ ready: true, n: 2 }, { ready: 'false', n: '3' }, { ready: true, n: null }, { n: 'x' }];
  it('counts rows, present values and yes/no values', () => {
    expect(aggregate(rows, '', 'count')).toBe(4);
    expect(aggregate(rows, 'n', 'count')).toBe(3);
    expect(aggregate(rows, 'ready', 'countTrue')).toBe(2);
    expect(aggregate(rows, 'ready', 'countFalse')).toBe(1);
  });
  it('sums, averages and picks extremes over numeric values only', () => {
    expect(aggregate(rows, 'n', 'sum')).toBe(5);
    expect(aggregate(rows, 'n', 'avg')).toBe(2.5);
    expect(aggregate(rows, 'n', 'min')).toBe(2);
    expect(aggregate(rows, 'n', 'max')).toBe(3);
    expect(aggregate([], 'n', 'sum')).toBeNull();
  });
});
