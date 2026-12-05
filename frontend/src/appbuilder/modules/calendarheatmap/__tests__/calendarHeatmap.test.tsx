/**
 * Calendar heatmap: rows -> days (SQL rows and a chart answer), the layout
 * helpers, empty states and the click event. Invented data.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { CalendarHeatmapComponent } from '../CalendarHeatmapComponent';
import { buildCalendar, cellPos, monthBorder, monthStarts, stripsOf } from '../calendarModel';
import { dayNumber } from '../../vizkit';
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

const draw = (properties: Record<string, any>, rows: any[], chart?: any) => {
  q.rows = rows;
  q.chart = chart;
  return render(
    <CalendarHeatmapComponent
      component={{ id: 'cal1', type: 'calendarheatmap', content: 'Orders per day', properties: { queryName: 'q', ...properties } } as any}
      editMode={false}
      pageId={7}
    />
  ).container;
};

describe('calendar model', () => {
  it('folds several rows of a day with the aggregation and skips unreadable dates', () => {
    const rows = [
      { d: '2026-10-05T00:00:00', v: 3 },
      { d: '2026-10-05T13:00:00', v: 4 },
      { d: '2026-10-06', v: '7' },
      { d: 'kaputt', v: 1 },
      { d: null, v: 2 }
    ];
    const sum = buildCalendar(rows, 'd', 'v', 'sum');
    expect(sum.cells.get(dayNumber('2026-10-05'))?.value).toBe(7);
    expect(sum.cells.get(dayNumber('2026-10-06'))?.value).toBe(7);
    expect(sum.skipped).toBe(2);
    expect(sum.total).toBe(14);
    expect(buildCalendar(rows, 'd', 'v', 'count').cells.get(dayNumber('2026-10-05'))?.value).toBe(2);
    expect(buildCalendar(rows, 'd', 'v', 'max').cells.get(dayNumber('2026-10-05'))?.value).toBe(4);
    // the raw x of the day is kept for the click (chart query local text)
    expect(sum.cells.get(dayNumber('2026-10-05'))?.raw).toBe('2026-10-05T00:00:00');
  });

  it('keeps the calendar day of the text, never shifted through the browser zone', () => {
    const m = buildCalendar([{ d: '2026-03-29T00:00:00', v: 1 }], 'd', 'v', 'sum');
    expect([...m.cells.values()][0].key).toBe('2026-03-29');
  });

  it('one strip up to a year, one strip per calendar year beyond', () => {
    expect(stripsOf(dayNumber('2026-01-01'), dayNumber('2026-12-31'))).toHaveLength(1);
    const two = stripsOf(dayNumber('2025-03-01'), dayNumber('2026-06-30'));
    expect(two.map(s => s.label)).toEqual(['2025', '2026']);
  });

  it('places Monday in row 0 and draws a staircase month border', () => {
    const strip = stripsOf(dayNumber('2026-10-01'), dayNumber('2026-11-30'))[0];
    // 2026-10-05 is a Monday, 2026-11-01 a Sunday
    expect(cellPos(strip, dayNumber('2026-10-05')).row).toBe(0);
    expect(cellPos(strip, dayNumber('2026-11-01')).row).toBe(6);
    expect(monthStarts(strip)).toEqual([dayNumber('2026-10-01'), dayNumber('2026-11-01')]);
    expect(monthBorder(strip, dayNumber('2026-11-01'), 10)).toMatch(/^M\d+,0V60H\d+V70$/);
  });
});

describe('calendar heatmap widget', () => {
  const days = Array.from({ length: 40 }, (_, i) => ({ day: `2026-09-${String((i % 30) + 1).padStart(2, '0')}T00:00:00`, tickets: i }));

  it('draws one cell per day of the range and the scale legend', () => {
    const c = draw({ dateField: 'day', valueField: 'tickets' }, days.slice(0, 30));
    // 30 day cells + legend swatches (5)
    expect(c.querySelectorAll('svg[data-export="chart"] g rect').length).toBeGreaterThanOrEqual(35);
    expect(screen.getByText('Less')).toBeInTheDocument();
  });

  it('takes x and the first metric of a chart answer when no field is set', () => {
    const chart = {
      columns: [
        { name: 'created_at', role: 'x', type: 'time', grain: 'day' },
        { name: 'returns', role: 'metric', label: 'Returns', format: 'integer' }
      ]
    };
    draw(
      {},
      [
        { created_at: '2026-10-01T00:00:00', returns: 12 },
        { created_at: '2026-10-02T00:00:00', returns: 30 }
      ],
      chart
    );
    // the automatic summary is off by default and reachable as the title tooltip
    expect(screen.getByTitle(/2026-10-01 – 2026-10-02 · Returns · Total 42/)).toBeInTheDocument();
  });

  it('says what is missing instead of drawing an empty grid', () => {
    draw({}, [{ a: 1 }]);
    expect(screen.getByText('No date column (dateField) configured')).toBeInTheDocument();
  });

  it('emits appbuilder-chart-point with the day as x on click (drill)', () => {
    const seen: any[] = [];
    const on = (e: any) => seen.push(e.detail);
    document.addEventListener(CHART_POINT_EVENT, on);
    const c = draw({ dateField: 'day', valueField: 'tickets', pointClick: 'drill' }, [{ day: '2026-10-07T00:00:00', tickets: 5 }]);
    fireEvent.click(c.querySelector('svg[data-export="chart"] g rect')!);
    document.removeEventListener(CHART_POINT_EVENT, on);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      version: 1,
      componentId: 'cal1',
      pageId: 7,
      queryName: 'q',
      intent: 'drill',
      point: { x: '2026-10-07T00:00:00', groups: {} },
      value: 5,
      chartType: 'calendarheatmap'
    });
  });

  it('emits nothing without pointClick', () => {
    const seen: any[] = [];
    const on = (e: any) => seen.push(e.detail);
    document.addEventListener(CHART_POINT_EVENT, on);
    const c = draw({ dateField: 'day', valueField: 'tickets' }, [{ day: '2026-10-07', tickets: 5 }]);
    fireEvent.click(c.querySelector('svg[data-export="chart"] g rect')!);
    document.removeEventListener(CHART_POINT_EVENT, on);
    expect(seen).toHaveLength(0);
  });
});
