/**
 * The parity options drawn by the real recharts (only the container is given a size - jsdom has no layout).
 * Invented data, no installation contents.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ChartComponent } from '../ChartComponent';
import { CHART_POINT_EVENT } from '../pointClick';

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
const rows = vi.hoisted(() => ({ current: [] as any[], events: [] as any[] }));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: (name: any) => ({
    exists: !!name,
    data: name === 'events' ? rows.events : name ? rows.current : [],
    loading: false,
    error: null,
    row: null,
    run: () => {},
    truncated: false
  }),
  usePageQueryNames: () => []
}));
vi.mock('../../../utils/tenants', () => ({ needsTenants: () => false, useTenants: () => {} }));
vi.mock('../../../services/mappingListCache', () => ({ useMappingItems: () => [], findMappingItem: () => undefined }));
vi.mock('recharts', async orig => {
  const real: any = await orig();
  return { ...real, ResponsiveContainer: ({ children }: any) => React.cloneElement(children, { width: 560, height: 280 }) };
});

const DAYS = Array.from({ length: 8 }, (_, i) => `2026-10-0${i + 1}T00:00:00`);
const DATA = DAYS.map((day, i) => ({
  day,
  returns: 100 + i * 10,
  returns__band_lo: 90 + i * 8,
  returns__band_hi: 130 + i * 9,
  other: 40 + i,
  limit: i < 4 ? 150 : 170
}));

const draw = (properties: Record<string, any>, data: any[] = DATA) => {
  rows.current = data;
  return render(
    <ChartComponent
      component={{ id: 'c1', type: 'chart', content: 'Returns', properties: { queryName: 'q', xField: 'day', ...properties } } as any}
      editMode={false}
      pageId={4}
    />
  ).container;
};

describe('default chart: none of the new marks', () => {
  it.each([
    ['bar', { chartType: 'bar', yFields: 'returns,other' }],
    ['line', { chartType: 'line', yFields: 'returns' }],
    ['pie', { chartType: 'pie', yFields: 'returns' }]
  ])('%s', (_n, props) => {
    const c = draw(props);
    expect(c.querySelector('svg.recharts-surface')).not.toBeNull();
    for (const sel of [
      '.recharts-reference-line',
      '.recharts-reference-area',
      '.recharts-brush',
      '.recharts-label-list text',
      'button[aria-haspopup="menu"]'
    ]) {
      expect(c.querySelector(sel)).toBeNull();
    }
    // band columns are not mistaken for series when yFields is given
    expect(screen.queryByText(/usual range/)).toBeNull();
  });
});

describe('parity marks', () => {
  it('draws the band of a chart query (auto) as a range area and names it in the legend', () => {
    const c = draw({ chartType: 'line', yFields: 'returns', bands: 'auto' });
    expect(c.querySelectorAll('.recharts-area').length).toBe(1);
    expect(screen.getByText('returns: usual range')).toBeInTheDocument();
  });

  it('band columns do not become series when the series are auto-detected', () => {
    draw({ chartType: 'line', bands: 'auto' });
    expect(screen.queryByText('returns__band_lo')).toBeNull();
    expect(screen.getByText('returns')).toBeInTheDocument();
  });

  it('long format: series values named as band edges become the band, not lines', () => {
    const long = DAYS.flatMap((day, i) => [
      { day, series: 'today', value: 10 + i },
      { day, series: 'usual_low', value: 8 + i },
      { day, series: 'usual_high', value: 14 + i }
    ]);
    const c = draw(
      {
        chartType: 'line',
        seriesField: 'series',
        valueField: 'value',
        bands: JSON.stringify([{ low: 'usual_low', high: 'usual_high', label: 'Usual range' }])
      },
      long
    );
    expect(c.querySelectorAll('.recharts-line').length).toBe(1);
    expect(c.querySelectorAll('.recharts-area').length).toBe(1);
    expect(screen.getByText('Usual range')).toBeInTheDocument();
    expect(screen.queryByText('usual_low')).toBeNull();
  });

  it('draws static thresholds with their label and column thresholds as a dashed step line', () => {
    const c = draw({
      chartType: 'line',
      yFields: 'returns',
      referenceLines: JSON.stringify([
        { value: 160, label: 'Alert limit', tone: 'critical' },
        { field: 'limit', label: 'SLO' }
      ])
    });
    const line = c.querySelector('.recharts-reference-line line')!;
    expect(line.getAttribute('stroke-dasharray')).toBe('6 3');
    expect(screen.getByText('Alert limit')).toBeInTheDocument();
    expect(screen.getByText('SLO')).toBeInTheDocument();
    expect(c.querySelectorAll('.recharts-line').length).toBe(2);
  });

  it('places event markers from a second query and lists them in the table twin', () => {
    rows.events = [
      { time: '2026-10-03T08:00:00', label: 'Rule change' },
      { time: '2027-01-01T00:00:00', label: 'Later' }
    ];
    const c = draw({ chartType: 'line', yFields: 'returns', eventsQuery: 'events' });
    expect(c.querySelectorAll('.recharts-reference-line').length).toBe(1);
    expect(screen.getByText(/Events outside the drawn range: 1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Table/ }));
    expect(screen.getByText('Rule change')).toBeInTheDocument();
  });

  it('writes value labels in the series format and lays bars down', () => {
    const c = draw({
      chartType: 'bar',
      yFields: 'returns',
      orientation: 'horizontal',
      valueLabels: 'all',
      seriesFormats: JSON.stringify({ returns: 'integer' })
    });
    expect(c.querySelectorAll('.recharts-label-list text').length).toBe(DATA.length);
    // lying: the categories are on the y axis
    expect(c.querySelector('.recharts-yAxis .recharts-cartesian-axis-tick-value')?.textContent).toBe(DAYS[0]);
  });

  it('100 % stack shows shares on the axis', () => {
    const c = draw({ chartType: 'bar', yFields: 'returns,other', stacked: 'true', stackMode: 'expand' });
    const ticks = Array.from(c.querySelectorAll('.recharts-yAxis .recharts-cartesian-axis-tick-value')).map(n => n.textContent);
    expect(ticks).toEqual(['0%', '25%', '50%', '75%', '100%']);
  });

  it('log axis with powers of ten', () => {
    const c = draw({ chartType: 'line', yFields: 'returns', yScale: 'log' });
    const ticks = Array.from(c.querySelectorAll('.recharts-yAxis .recharts-cartesian-axis-tick-value')).map(n => n.textContent);
    expect(ticks).toEqual(['100', '1,000']);
  });

  it('donut carries the total in the middle', () => {
    draw({ chartType: 'pie', yFields: 'returns', pieVariant: 'donut' }, DATA.slice(0, 3));
    expect(screen.getByText('330')).toBeInTheDocument();
    expect(screen.getByText('Total')).toBeInTheDocument();
  });

  it('brush below a time axis', () => {
    expect(draw({ chartType: 'line', yFields: 'returns', zoom: 'brush' }).querySelector('.recharts-brush')).not.toBeNull();
  });

  it('export menu offers image and data', () => {
    draw({ chartType: 'bar', yFields: 'returns', exportMenu: 'true' });
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(screen.getAllByRole('menuitem').map(m => m.textContent)).toEqual(['Image (PNG)', 'Data (CSV)', 'Data (Excel)']);
  });

  it('a click on a bar announces the point with pointClick set, never without', () => {
    const seen: any[] = [];
    const on = (e: Event) => seen.push((e as CustomEvent).detail);
    document.addEventListener(CHART_POINT_EVENT, on);
    let c = draw({ chartType: 'bar', yFields: 'returns' });
    fireEvent.click(c.querySelector('.recharts-bar-rectangle path')!);
    expect(seen).toHaveLength(0);
    c.remove();
    c = draw({ chartType: 'bar', yFields: 'returns', pointClick: 'drill' });
    fireEvent.click(c.querySelector('.recharts-bar-rectangle path')!);
    document.removeEventListener(CHART_POINT_EVENT, on);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ version: 1, componentId: 'c1', pageId: 4, queryName: 'q', intent: 'drill', point: { x: DAYS[0], groups: {} }, value: 100 });
  });
});
