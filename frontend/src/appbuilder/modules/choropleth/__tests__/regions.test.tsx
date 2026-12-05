/**
 * Choropleth "regions" mode: first-level regions of one country from the
 * lazily loaded Natural Earth admin-1 file, country from the codes, names and
 * short codes as aliases, click event. Invented values.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChoroplethComponent } from '../ChoroplethComponent';
import { inferCountry, loadRegions, regionCountries, regionView } from '../regions';
import { aliasIndex, buildChoropleth } from '../choroplethModel';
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

const draw = (properties: Record<string, any>, rows: any[], chart?: any) => {
  q.rows = rows;
  q.chart = chart;
  return render(
    <ChoroplethComponent
      component={{ id: 'reg1', type: 'choropleth', content: 'Orders by state', properties: { queryName: 'q', mapLevel: 'regions', ...properties } } as any}
      editMode={false}
      pageId={4}
    />
  ).container;
};

describe('admin-1 region files', () => {
  it('one lazy file per country; the United States have their 51 states with codes, short codes and names', async () => {
    expect(regionCountries()).toContain('US');
    expect(regionCountries().length).toBeGreaterThan(200);
    const us = await loadRegions('us');
    expect(us.country).toBe('US');
    expect(us.regions).toHaveLength(51);
    const index = aliasIndex(us.regions);
    const m = buildChoropleth(
      [
        { c: 'US-NY', v: 1 },
        { c: 'NY', v: 2 },
        { c: 'New York', v: 3 },
        { c: 'Texas', v: 4 },
        { c: 'XX', v: 1 }
      ],
      'c',
      'v',
      'sum',
      index
    );
    expect(m.byShape.get('US-NY')?.value).toBe(6);
    expect(m.byShape.get('US-TX')?.value).toBe(4);
    expect([...m.unknown.keys()]).toEqual(['XX']);
    await expect(loadRegions('QQ')).rejects.toThrow();
  });

  it('infers the country from ISO 3166-2 codes and frames its main body', async () => {
    expect(inferCountry(['US-NY', 'US-TX', 'CA-ON'])).toBe('US');
    expect(inferCountry(['NY', 'Texas'])).toBeNull();
    const fr = await loadRegions('FR');
    const v = regionView(fr);
    const [x, y, w, h] = v.viewBox.split(' ').map(Number);
    // mainland France only (overseas departments are outside the frame), squeezed by cos(latitude)
    expect(w).toBeLessThan(15);
    expect(h).toBeLessThan(12);
    expect(y).toBeLessThan(-41);
    expect(x).toBeLessThan(-2);
    expect(v.k).toBeGreaterThan(0.6);
    expect(v.k).toBeLessThan(0.8);
  });
});

describe('choropleth regions mode', () => {
  it('draws the states from codes and a click sends the raw code as x', async () => {
    const got: any[] = [];
    const on = (e: Event) => got.push((e as CustomEvent).detail);
    document.addEventListener(CHART_POINT_EVENT, on);
    const c = draw(
      { pointClick: 'drill' },
      [
        { state: 'US-NY', orders: 12 },
        { state: 'US-TX', orders: 5 },
        { state: 'US-XX', orders: 1 }
      ],
      {
        columns: [
          { name: 'state', role: 'x' },
          { name: 'orders', role: 'metric', label: 'Orders' }
        ]
      }
    );
    await waitFor(() => expect(c.querySelectorAll('svg[data-export="chart"] path').length).toBe(51));
    expect(screen.getByTitle(/2 regions of US/)).toBeTruthy();
    expect(document.body.textContent).toContain('No region of US matches these values');
    const ny = c.querySelector('path[aria-label^="New York"]') as SVGPathElement;
    expect(ny.getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(ny, { key: 'Enter' });
    document.removeEventListener(CHART_POINT_EVENT, on);
    expect(got[0]).toMatchObject({ chartType: 'regionmap', intent: 'drill', point: { x: 'US-NY', groups: {} }, value: 12 });
  });

  it('asks for the country when the values carry no prefix, and takes regionCountry with names', async () => {
    draw({ regionField: 'state', valueField: 'orders' }, [{ state: 'Texas', orders: 3 }]);
    expect(screen.getByText(/Which country\?/)).toBeTruthy();
    const c = draw({ regionField: 'state', valueField: 'orders', regionCountry: 'US' }, [
      { state: 'Texas', orders: 3 },
      { state: 'California', orders: 2 }
    ]);
    await waitFor(() => expect(c.querySelectorAll('svg[data-export="chart"] path').length).toBe(51));
    expect(c.querySelector('path[aria-label^="Texas"]')).toBeTruthy();
  });
});
