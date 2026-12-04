/**
 * Time-series table: long and wide rows, comparison modes (previous, first,
 * a chart query's comparison column), sorting, colour rule, click event.
 * Invented data.
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { TimeSeriesTableComponent } from '../TimeSeriesTableComponent';
import { buildLong, buildWide, sortRows } from '../timeSeriesTableModel';
import { sparkPath } from '../Spark';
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

const ROWS = [
  { m: 'a', d: '2026-10-01T00:00:00', n: 10 },
  { m: 'a', d: '2026-10-02T00:00:00', n: 12 },
  { m: 'a', d: '2026-10-03T00:00:00', n: 18 },
  { m: 'b', d: '2026-10-01T00:00:00', n: 40 },
  { m: 'b', d: '2026-10-02T00:00:00', n: 30 },
  { m: 'b', d: '2026-10-02T00:00:00', n: 5 },
  { m: 'c', d: 'never', n: 1 }
];

const draw = (properties: Record<string, any>, rows: any[], chart?: any) => {
  q.rows = rows;
  q.chart = chart;
  return render(
    <TimeSeriesTableComponent
      component={{ id: 'ts1', type: 'timeseriestable', content: 'Time series', properties: { queryName: 'q', ...properties } } as any}
      editMode={false}
      pageId={5}
    />
  ).container;
};

describe('time-series table model', () => {
  it('builds one row per entity, folds same time points and compares with the previous point', () => {
    const m = buildLong(ROWS, 'm', 'd', 'n', 'sum', 'previous');
    const a = m.rows.find(r => r.key === 'a')!;
    const b = m.rows.find(r => r.key === 'b')!;
    expect([a.current, a.previous, a.change, a.changePct]).toEqual([18, 12, 6, 0.5]);
    expect([b.current, b.previous]).toEqual([35, 40]);
    expect(b.points).toHaveLength(2);
    expect(m.skipped).toBe(1);
    expect(a.lastRaw).toBe('2026-10-03T00:00:00');
  });

  it('compares with the first point or a comparison column', () => {
    expect(buildLong(ROWS, 'm', 'd', 'n', 'sum', 'first').rows.find(r => r.key === 'a')!.previous).toBe(10);
    const rows = [
      { m: 'x', d: '2026-10-01', n: 5, n__prev_1w: 4 },
      { m: 'x', d: '2026-10-02', n: 8, n__prev_1w: 10 }
    ];
    const x = buildLong(rows, 'm', 'd', 'n', 'sum', 'column', 'n__prev_1w').rows[0];
    expect([x.current, x.previous, x.change]).toEqual([8, 10, -2]);
  });

  it('wide rows: every value column is a table row', () => {
    const m = buildWide(
      [
        { d: '2026-10-01', a: 1, b: 7 },
        { d: '2026-10-02', a: 3, b: 5 }
      ],
      'd',
      ['a', 'b'],
      { a: 'Alerts' },
      'previous'
    );
    expect(m.rows.map(r => [r.label, r.current, r.change])).toEqual([
      ['Alerts', 3, 2],
      ['b', 5, -2]
    ]);
  });

  it('sorts with missing values last and draws a broken sparkline across gaps', () => {
    const rows = buildLong(ROWS, 'm', 'd', 'n', 'sum', 'previous').rows;
    expect(sortRows(rows, 'change', true).map(r => r.key)).toEqual(['a', 'b']);
    const { d } = sparkPath(
      [
        { t: 0, raw: 0, v: 1 },
        { t: 1, raw: 1, v: null },
        { t: 2, raw: 2, v: 3 }
      ],
      100,
      20
    );
    expect(d.match(/M/g)).toHaveLength(2);
  });
});

describe('time-series table widget', () => {
  it('reads time, entity, metric and its comparison column from a chart answer', () => {
    const chart = {
      columns: [
        { name: 'day', role: 'x' },
        { name: 'store', role: 'group' },
        { name: 'returns', role: 'metric', format: 'integer' },
        { name: 'returns__prev_1w', role: 'compare', metric: 'returns', offset: '1 week', output: 'actual' }
      ]
    };
    draw({}, [{ day: '2026-10-01T00:00:00', store: 'shop', returns: 30, returns__prev_1w: 20 }], chart);
    expect(screen.getByText('shop')).toBeInTheDocument();
    expect(screen.getByText(/vs\. comparison/, { selector: 'th button' })).toBeInTheDocument();
    expect(screen.getByText('+50.0%')).toBeInTheDocument();
  });

  it('colours an increase red when increase is bad, with an arrow', () => {
    draw({ entityField: 'm', timeField: 'd', valueFields: 'n', colorRule: 'upBad' }, ROWS);
    const row = screen.getByText('a').closest('tr')!;
    const change = within(row).getByText('+50.0%').closest('td')!;
    expect(change.style.color).toBe('rgb(192, 47, 47)');
    expect(change.querySelector('svg')).not.toBeNull();
  });

  it('sorts by a header click', () => {
    draw({ entityField: 'm', timeField: 'd', valueFields: 'n' }, ROWS);
    const names = () => Array.from(document.querySelectorAll('tbody tr td:first-child')).map(td => td.textContent);
    expect(names()).toEqual(['b', 'a']);
    fireEvent.click(screen.getByRole('button', { name: 'M' }));
    expect(names()).toEqual(['a', 'b']);
  });

  it('emits the entity as group and the last time as x on a row click', () => {
    const seen: any[] = [];
    const on = (e: any) => seen.push(e.detail);
    document.addEventListener(CHART_POINT_EVENT, on);
    draw({ entityField: 'm', timeField: 'd', valueFields: 'n', pointClick: 'drill' }, ROWS);
    fireEvent.click(screen.getByText('a'));
    document.removeEventListener(CHART_POINT_EVENT, on);
    expect(seen[0]).toMatchObject({ intent: 'drill', point: { x: '2026-10-03T00:00:00', groups: { m: 'a' } }, value: 18, chartType: 'timeseriestable' });
  });

  it('names a missing time column', () => {
    draw({}, [{ a: 1 }]);
    expect(screen.getByText('No time column (timeField) configured')).toBeInTheDocument();
  });
});
