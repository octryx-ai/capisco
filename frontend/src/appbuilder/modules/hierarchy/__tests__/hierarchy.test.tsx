/**
 * Sunburst and partition: rows -> tree (SQL rows and a chart answer), "Other"
 * bundling, zoom with breadcrumb, the leaf click event, empty states.
 * Invented data.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { SunburstComponent, arcPath } from '../../sunburst/SunburstComponent';
import { PartitionComponent } from '../../partition/PartitionComponent';
import { MAX_CHILDREN, buildTree, leafRows, partition, pointOf } from '../hierarchyModel';
import { CHART_POINT_EVENT } from '../../chart/pointClick';

beforeAll(() => {
  (global as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: any) => (o?.defaultValue ?? k).replace(/\{\{(\w+)\}\}/g, (_: string, n: string) => String(o?.[n] ?? '')),
    i18n: { language: 'en', resolvedLanguage: 'en' }
  })
}));
const q = vi.hoisted(() => ({ rows: [] as any[], chart: undefined as any }));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: (name: any) => ({
    exists: !!name,
    data: name ? q.rows : [],
    loading: false,
    error: null,
    row: null,
    run: () => {},
    truncated: false,
    chart: name ? q.chart : undefined
  }),
  usePageQueryNames: () => []
}));
vi.mock('../../vizkit/useBoxSize', () => ({ useBoxSize: () => ({ ref: () => {}, node: null, size: { w: 400, h: 300 } }) }));

const ROWS = [
  { country: 'US', store: 'm1', product: 'p16', amount: 30 },
  { country: 'US', store: 'm1', product: 'p15', amount: 10 },
  { country: 'US', store: 'm2', product: 'p22', amount: 20 },
  { country: 'DE', store: 'm3', product: 'p16', amount: 40 },
  { country: 'DE', store: 'm3', product: 'p16', amount: 5 },
  { country: 'FR', store: 'm4', product: 'p30', amount: 0 },
  { country: 'FR', store: 'm4', product: 'p30', amount: 'x' }
];

const draw = (C: React.FC<any>, properties: Record<string, any>, rows: any[], chart?: any) => {
  q.rows = rows;
  q.chart = chart;
  return render(
    <C component={{ id: 'h1', type: 'sunburst', content: 'Revenue by path', properties: { queryName: 'q', ...properties } }} editMode={false} pageId={3} />
  ).container;
};
const listen = () => {
  const seen: any[] = [];
  const on = (e: any) => seen.push(e.detail);
  document.addEventListener(CHART_POINT_EVENT, on);
  return { seen, stop: () => document.removeEventListener(CHART_POINT_EVENT, on) };
};

describe('hierarchy model', () => {
  it('sums rows per path, sorts by value and skips non-positive values', () => {
    const tree = buildTree(ROWS, ['country', 'store', 'product'], 'amount');
    expect(tree.root.value).toBe(105);
    expect(tree.root.children.map(c => [c.name, c.value])).toEqual([
      ['US', 60],
      ['DE', 45]
    ]);
    expect(tree.skipped).toBe(2);
    const m3 = tree.root.children[1].children[0];
    expect(m3.children[0].value).toBe(45);
    expect(pointOf(m3.children[0], tree.levels)).toEqual({ x: 'DE', groups: { store: 'm3', product: 'p16' } });
  });

  it('counts rows when no value column is set', () => {
    expect(buildTree(ROWS, ['country'], '').root.children.map(c => c.value)).toEqual([3, 2, 2]);
  });

  it('bundles more than 24 children into one "Other" per parent', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ a: 'X', b: `b${i}`, v: 100 - i }));
    const x = buildTree(rows, ['a', 'b'], 'v', 'Other').root.children[0];
    expect(x.children).toHaveLength(MAX_CHILDREN);
    expect(x.children[MAX_CHILDREN - 1]).toMatchObject({ other: true, name: 'Other (7)' });
  });

  it('lays out shares of the focus and lists the leaves', () => {
    const tree = buildTree(ROWS, ['country', 'store'], 'amount');
    const slices = partition(tree.root, 2);
    expect(slices.filter(s => s.level === 1).map(s => +(s.a1 - s.a0).toFixed(3))).toEqual([0.571, 0.429]);
    expect(leafRows(tree.root, tree.levels)).toContainEqual({ country: 'US', store: 'm2', __value: 20 });
  });

  it('draws a closed annular sector', () => {
    expect(arcPath(0, 0.25, 10, 20)).toMatch(/^M0.00,-20.00A20,20 0 0 1 20.00,0.00L10.00,0.00A10,10 0 0 0 0.00,-10.00Z$/);
  });
});

describe.each([
  ['sunburst', SunburstComponent],
  ['partition', PartitionComponent]
] as const)('%s widget', (type, C) => {
  it('takes x + splits as levels and the first metric as value from a chart answer', () => {
    const chart = {
      columns: [
        { name: 'country', role: 'x' },
        { name: 'store', role: 'group' },
        { name: 'amount', role: 'metric', label: 'Amount', format: 'integer' }
      ]
    };
    draw(C, {}, ROWS.slice(0, 5), chart);
    expect(screen.getByTitle(/Total 105/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^US: 60$/ }).length).toBe(1);
  });

  it('zooms into a branch on click and back with the breadcrumb', () => {
    draw(C, { levelFields: 'country,store,product', valueField: 'amount' }, ROWS);
    fireEvent.click(screen.getByRole('button', { name: /^US: 60$/ }));
    expect(screen.getByText('US', { selector: '[aria-current="location"]' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^DE: 45$/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByRole('button', { name: /^DE: 45$/ })).toBeInTheDocument();
  });

  it(`emits the leaf as point (x = first level, groups = deeper levels), chartType ${type}`, () => {
    const l = listen();
    draw(C, { levelFields: 'country,store', valueField: 'amount', pointClick: 'drill' }, ROWS);
    fireEvent.click(screen.getByRole('button', { name: /^DE: 45$/ }));
    fireEvent.click(screen.getByRole('button', { name: /^m3: 45$/ }));
    l.stop();
    expect(l.seen).toHaveLength(1);
    expect(l.seen[0]).toMatchObject({ intent: 'drill', point: { x: 'DE', groups: { store: 'm3' } }, value: 45, chartType: type, queryName: 'q' });
  });

  it('a branch click zooms without an event; the breadcrumb button sends the branch', () => {
    const l = listen();
    draw(C, { levelFields: 'country,store', valueField: 'amount', pointClick: 'select' }, ROWS);
    fireEvent.click(screen.getByRole('button', { name: /^US: 60$/ }));
    expect(l.seen).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Select this branch' }));
    l.stop();
    expect(l.seen[0]).toMatchObject({ intent: 'select', point: { x: 'US', groups: {} } });
  });

  it('names the missing configuration', () => {
    draw(C, {}, [{ a: 1 }]);
    expect(screen.getByText('No level columns (levelFields) configured')).toBeInTheDocument();
  });
});
