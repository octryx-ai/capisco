/**
 * Bullet: rows -> bullets (range columns, fixed ranges, chart answer metrics),
 * shared scale, empty state, click event. Invented data.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { BulletComponent } from '../BulletComponent';
import { buildBullets, parseRanges, sharedDomain, versusTarget } from '../bulletModel';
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
vi.mock('../../vizkit/useBoxSize', () => ({ useBoxSize: () => ({ ref: () => {}, node: null, size: { w: 600, h: 200 } }) }));

const draw = (properties: Record<string, any>, rows: any[], chart?: any) => {
  q.rows = rows;
  q.chart = chart;
  return render(
    <BulletComponent
      component={{ id: 'b1', type: 'bullet', content: 'Targets', properties: { queryName: 'q', ...properties } } as any}
      editMode={false}
      pageId={1}
    />
  ).container;
};

describe('bullet model', () => {
  it('reads ranges from columns, else from the fixed list, and the scale end', () => {
    const [a, b] = buildBullets(
      [
        { l: 'A', v: 40, t: 50, r1: 60, r2: 30 },
        { l: 'B', v: 120, t: null }
      ],
      { labelField: 'l', valueField: 'v', targetField: 't', rangeFields: ['r1', 'r2'], ranges: [50, 100], fallbackLabel: 'x' }
    );
    expect(a).toMatchObject({ label: 'A', actual: 40, target: 50, ranges: [30, 60], max: 60, min: 0 });
    expect(b).toMatchObject({ actual: 120, target: null, ranges: [50, 100], max: 120 });
    expect(versusTarget(a)).toBe(-0.2);
    expect(versusTarget(b)).toBeNull();
  });

  it('parses a fixed list in any separator and builds a shared domain with round ticks', () => {
    expect(parseRanges('0.7; 0.5, 1')).toEqual([0.5, 0.7, 1]);
    const d = sharedDomain(buildBullets([{ v: 37 }, { v: 81 }], { labelField: '', valueField: 'v', fallbackLabel: 'Score' }));
    expect(d.min).toBe(0);
    expect(d.ticks[d.ticks.length - 1]).toBeGreaterThanOrEqual(81);
  });
});

describe('bullet widget', () => {
  it('takes x, actual, target and range metrics from a chart answer', () => {
    const chart = {
      columns: [
        { name: 'tenant', role: 'x' },
        { name: 'rate', role: 'metric', label: 'Catch rate', format: 'percent' },
        { name: 'goal', role: 'metric', label: 'Goal' },
        { name: 'poor', role: 'metric' },
        { name: 'good', role: 'metric' }
      ]
    };
    draw({}, [{ tenant: 'Tenant A', rate: 0.7, goal: 0.75, poor: 0.5, good: 1 }], chart);
    expect(screen.getByLabelText('Tenant A: 70.0% / 75.0%')).toBeInTheDocument();
    expect(screen.getByText('Goal 75.0% · -6.7%')).toBeInTheDocument();
  });

  it('draws one band per range, the bar and the target tick', () => {
    const c = draw({ labelField: 'l', valueField: 'v', targetField: 't', ranges: '50,80,100' }, [{ l: 'A', v: 60, t: 75 }]);
    const g = c.querySelector('svg[data-export="chart"] g')!;
    // hit area + 3 bands + bar
    expect(g.querySelectorAll('rect')).toHaveLength(5);
    expect(g.querySelectorAll('line')).toHaveLength(1);
  });

  it('emits the label as x on click', () => {
    const seen: any[] = [];
    const on = (e: any) => seen.push(e.detail);
    document.addEventListener(CHART_POINT_EVENT, on);
    draw({ labelField: 'l', valueField: 'v', pointClick: 'select' }, [{ l: 'Tenant B', v: 3 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Tenant B: 3' }));
    document.removeEventListener(CHART_POINT_EVENT, on);
    expect(seen[0]).toMatchObject({ intent: 'select', point: { x: 'Tenant B', groups: {} }, value: 3, chartType: 'bullet' });
  });

  it('names a missing value column', () => {
    draw({}, [{ a: 1 }]);
    expect(screen.getByText('No value column (valueField) configured')).toBeInTheDocument();
  });
});
