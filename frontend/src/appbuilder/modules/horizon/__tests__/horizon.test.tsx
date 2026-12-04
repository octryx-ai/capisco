/**
 * Horizon: rows -> series on a shared time axis (long and wide), layer
 * geometry, chart answer columns, hover + click event, empty state.
 * Invented data.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { HorizonComponent } from '../HorizonComponent';
import { buildHorizon, layerPath, meanOf } from '../horizonModel';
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
vi.mock('../../vizkit/useBoxSize', () => ({ useBoxSize: () => ({ ref: () => {}, node: null, size: { w: 400, h: 200 } }) }));

const LONG = [
  { h: '2026-11-01T00:00:00', s: 'A', v: 1 },
  { h: '2026-11-01T01:00:00', s: 'A', v: 5 },
  { h: '2026-11-01T02:00:00', s: 'A', v: 9 },
  { h: '2026-11-01T00:00:00', s: 'B', v: 4 },
  { h: '2026-11-01T02:00:00', s: 'B', v: -2 },
  { h: 'never', s: 'B', v: 1 }
];

const draw = (properties: Record<string, any>, rows: any[], chart?: any) => {
  q.rows = rows;
  q.chart = chart;
  return render(
    <HorizonComponent
      component={{ id: 'hz1', type: 'horizon', content: 'Wall', properties: { queryName: 'q', ...properties } } as any}
      editMode={false}
      pageId={4}
    />
  ).container;
};

describe('horizon model', () => {
  it('aligns series on the union of times with gaps as null', () => {
    const m = buildHorizon(LONG, 'h', 's', ['v']);
    expect(m.times).toHaveLength(3);
    expect(m.series.find(s => s.key === 'B')!.values).toEqual([4, null, -2]);
    expect(m.series.find(s => s.key === 'A')!.last).toBe(9);
    expect(m.skipped).toBe(1);
    expect(meanOf([4, null, -2])).toBe(1);
  });

  it('wide rows: each value column is a series', () => {
    const m = buildHorizon([{ h: '2026-11-01', a: 1, b: 2 }], 'h', '', ['a', 'b']);
    expect(m.series.map(s => s.key)).toEqual(['a', 'b']);
  });

  it('cuts a value into layers: layer 0 full, layer 1 partial, layer 2 empty', () => {
    const xs = [0, 10];
    expect(layerPath(xs, [6, 6], 0, 4, 0, 1, 20)).toBe('M0.0,20L0.0,0.0L10.0,0.0L10.0,20Z');
    expect(layerPath(xs, [6, 6], 0, 4, 1, 1, 20)).toBe('M0.0,20L0.0,10.0L10.0,10.0L10.0,20Z');
    expect(layerPath(xs, [6, 6], 0, 4, 2, 1, 20)).toBe('');
    // below the baseline only the negative side draws
    expect(layerPath(xs, [-2, -2], 0, 4, 0, -1, 20)).toBe('M0.0,20L0.0,10.0L10.0,10.0L10.0,20Z');
    expect(layerPath(xs, [-2, -2], 0, 4, 0, 1, 20)).toBe('');
  });
});

describe('horizon widget', () => {
  it('takes x, the split and the first metric of a chart answer', () => {
    const chart = {
      columns: [
        { name: 'hour', role: 'x' },
        { name: 'tenant', role: 'group' },
        { name: 'orders', role: 'metric', format: 'integer' }
      ]
    };
    draw(
      {},
      [
        { hour: '2026-11-01T00:00:00', tenant: 'Tenant A', orders: 3 },
        { hour: '2026-11-01T01:00:00', tenant: 'Tenant A', orders: 8 }
      ],
      chart
    );
    expect(screen.getByText('Tenant A')).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
  });

  it('emits the time under the pointer as x and the row series as group', () => {
    const seen: any[] = [];
    const on = (e: any) => seen.push(e.detail);
    document.addEventListener(CHART_POINT_EVENT, on);
    const c = draw({ timeField: 'h', seriesField: 's', valueFields: 'v', pointClick: 'drill' }, LONG);
    const svg = c.querySelector('svg[data-export="chart"]') as SVGSVGElement;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    // row 1 (B), far right = last time point
    fireEvent.mouseMove(svg, { clientX: 395, clientY: 30 });
    fireEvent.click(svg);
    document.removeEventListener(CHART_POINT_EVENT, on);
    expect(seen[0]).toMatchObject({ intent: 'drill', point: { x: '2026-11-01T02:00:00', groups: { s: 'B' } }, value: -2, chartType: 'horizon' });
  });

  it('names a missing time column', () => {
    draw({}, [{ a: 1 }]);
    expect(screen.getByText('No time column (timeField) configured')).toBeInTheDocument();
  });
});
