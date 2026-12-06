import { nodeBaseSizes, nodeSizeScale, scaledShare } from '../graphNodeSizing';
import { buildGraphFromEdgeList } from '../graphModel';

const rows = [
  { source: 'hub', target: 'small', revenue: '100' },
  { source: 'hub', target: 'big', revenue: '10000' },
  { source: 'hub', target: 'none', revenue: '' }
];

describe('node size by a value field', () => {
  it('sizes nodes by their value, not by their degree', () => {
    const graph = buildGraphFromEdgeList(rows, { sourceField: 'source', targetField: 'target', nodeAttributes: { size: { target: 'revenue' } } });
    const sizes = nodeBaseSizes(graph.nodes, 'sqrt');
    expect(sizes.get('big')!).toBeGreaterThan(sizes.get('small')!);
    // the hub has the highest degree but no value: it gets the smallest diameter
    expect(sizes.get('hub')).toBe(sizes.get('none'));
    expect(sizes.get('hub')!).toBeLessThan(sizes.get('small')!);
  });

  it('keeps the degree sizing when no node has a value', () => {
    const graph = buildGraphFromEdgeList(rows, { sourceField: 'source', targetField: 'target' });
    const sizes = nodeBaseSizes(graph.nodes, 'sqrt');
    expect(sizes.get('hub')!).toBeGreaterThan(sizes.get('big')!);
  });

  it('maps a value on the chosen scale', () => {
    expect(scaledShare(25, 0, 100, 'linear')).toBeCloseTo(0.25);
    expect(scaledShare(25, 0, 100, 'sqrt')).toBeCloseTo(0.5);
    expect(scaledShare(9, 0, 99, 'log')).toBeCloseTo(Math.log1p(9) / Math.log1p(99));
    expect(scaledShare(5, 5, 5, 'linear')).toBe(1);
    expect(nodeSizeScale('log')).toBe('log');
    expect(nodeSizeScale('anything')).toBe('sqrt');
  });
});
