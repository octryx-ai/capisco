/**
 * Choropleth: codes (ISO2 / ISO3 / numeric) -> bundled outlines, unknown codes
 * reported, chart answer columns, click event. Invented values.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import shapes from '../../../assets/countries.json';
import { ChoroplethComponent } from '../ChoroplethComponent';
import { aliasIndex, buildChoropleth, fitBox } from '../choroplethModel';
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
vi.mock('../../vizkit/useBoxSize', () => ({ useBoxSize: () => ({ ref: () => {}, node: null, size: { w: 600, h: 320 } }) }));

const index = aliasIndex(shapes as any);
const draw = (properties: Record<string, any>, rows: any[], chart?: any) => {
  q.rows = rows;
  q.chart = chart;
  return render(
    <ChoroplethComponent
      component={{ id: 'map1', type: 'choropleth', content: 'Orders by country', properties: { queryName: 'q', ...properties } } as any}
      editMode={false}
      pageId={2}
    />
  ).container;
};

describe('choropleth model', () => {
  it('resolves ISO2, ISO3 and numeric codes to the same country and sums them', () => {
    const m = buildChoropleth(
      [
        { c: 'JP', v: 1 },
        { c: 'JPN', v: 2 },
        { c: 392, v: 3 },
        { c: '0840', v: 4 }
      ],
      'c',
      'v',
      'sum',
      index
    );
    expect(m.byShape.get('JPN')?.value).toBe(6);
    expect(m.byShape.get('USA')?.value).toBe(4);
    expect(m.byShape.get('JPN')?.raw).toBe('JP');
  });

  it('counts unknown codes and ignores empty ones', () => {
    const m = buildChoropleth(
      [
        { c: 'ZZ', v: 1 },
        { c: 'ZZ', v: 1 },
        { c: '', v: 1 },
        { c: null, v: 1 },
        { c: 'N/A', v: 1 }
      ],
      'c',
      'v',
      'sum',
      index
    );
    expect([...m.unknown.entries()]).toEqual([['ZZ', 2]]);
    expect(m.byShape.size).toBe(0);
  });

  it('fits the view to the countries with data', () => {
    const jp = index.get('JP')!;
    const [x, y, w, h] = fitBox([jp]).split(' ').map(Number);
    expect(x).toBeLessThan(130.9);
    expect(x + w).toBeGreaterThan(142);
    expect(y).toBeLessThan(-41.5);
    expect(y + h).toBeGreaterThan(-33.5);
  });
});

describe('choropleth widget', () => {
  it('fills countries with a value and names unknown codes', async () => {
    const c = draw({ countryField: 'country', valueField: 'n' }, [
      { country: 'JP', n: 10 },
      { country: 'US', n: 5 },
      { country: 'XX', n: 3 }
    ]);
    await waitFor(() => expect(c.querySelector('svg[data-export="chart"]')).not.toBeNull());
    expect(screen.getByLabelText('Japan: 10')).toBeInTheDocument();
    expect(screen.getByText(/1 codes have no country outline and are not drawn: XX\./)).toBeInTheDocument();
  });

  it('reads x and the first metric of a chart answer', async () => {
    const chart = {
      columns: [
        { name: 'customer_country', role: 'x' },
        { name: 'returns', role: 'metric', label: 'Returns', format: 'integer' }
      ]
    };
    draw({}, [{ customer_country: 'FRA', returns: 1200 }], chart);
    await waitFor(() => expect(screen.getByLabelText('France: 1,200')).toBeInTheDocument());
    expect(screen.getByTitle(/Returns · 1 countries/)).toBeInTheDocument();
  });

  it('emits the raw code as x on click', async () => {
    const seen: any[] = [];
    const on = (e: any) => seen.push(e.detail);
    document.addEventListener(CHART_POINT_EVENT, on);
    draw({ countryField: 'country', valueField: 'n', pointClick: 'drill' }, [{ country: 'JPN', n: 10 }]);
    const ch = await screen.findByLabelText('Japan: 10');
    fireEvent.click(ch);
    document.removeEventListener(CHART_POINT_EVENT, on);
    expect(seen[0]).toMatchObject({ intent: 'drill', point: { x: 'JPN', groups: {} }, value: 10, chartType: 'choropleth' });
  });

  it('names a missing country column', async () => {
    draw({}, [{ a: 1 }]);
    await waitFor(() => expect(screen.getByText('No country column (countryField) configured')).toBeInTheDocument());
  });
});
