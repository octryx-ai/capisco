/**
 * Cross-filter highlight of the chart family (vizkit/highlight.ts): the value a widget set stays full, the
 * rest is muted - as in the chart widget. The rule (pure) and the drawn marks of calendar, sunburst,
 * bullet, gantt, horizon and the time-series table.
 */
import React from 'react';
import { act, render } from '@testing-library/react';
import { crossHighlight, filterMatches, MUTED_OPACITY } from '../highlight';
import { xFieldOf } from '../../../crossfilter/model';
import type { CrossFilter } from '../../../crossfilter/model';
import { resetCrossFilters, setCrossFilters } from '../../../crossfilter/state';
import { CalendarHeatmapComponent } from '../../calendarheatmap/CalendarHeatmapComponent';
import { SunburstComponent } from '../../sunburst/SunburstComponent';
import { BulletComponent } from '../../bullet/BulletComponent';
import { GanttComponent } from '../../gantt/GanttComponent';
import { HorizonComponent } from '../../horizon/HorizonComponent';
import { TimeSeriesTableComponent } from '../../timeseriestable/TimeSeriesTableComponent';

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
const q = vi.hoisted(() => ({ rows: [] as any[] }));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: (name: any) => ({ exists: !!name, data: name ? q.rows : [], loading: false, error: null, row: null, run: () => {}, truncated: false }),
  usePageQueryNames: () => []
}));
vi.mock('../useBoxSize', () => ({ useBoxSize: () => ({ ref: () => {}, node: null, size: { w: 600, h: 300 } }) }));

const cf = (field: string, value: any, sourceId = 'w1', range: CrossFilter['range'] = null): CrossFilter => ({
  field,
  value,
  sourceId,
  sourceQuery: 'q',
  range
});

afterEach(() => act(() => resetCrossFilters()));

describe('the rule', () => {
  it('nothing chosen: every mark full', () => {
    const h = crossHighlight([], 'w1', 'store');
    expect(h.active).toBe(false);
    expect(h.opacity('a')).toBe(1);
  });

  it('only filters of this widget count; a field the mark does not carry does not decide', () => {
    const h = crossHighlight([cf('store', 'shop-a'), cf('store', 'shop-b', 'other')], 'w1', 'store');
    expect(h.active).toBe(true);
    expect(h.isChosen('shop-a')).toBe(true);
    expect(h.opacity('shop-b')).toBe(MUTED_OPACITY);
    const g = crossHighlight([cf('tenant', 'Tenant A')], 'w1', 'day');
    expect(g.xFiltered).toBe(false);
    expect(g.isChosen('2026-11-01', { tenant: 'Tenant A' })).toBe(true);
    expect(g.isChosen('2026-11-01', { tenant: 'Tenant B' })).toBe(false);
    expect(g.isChosen('2026-11-01')).toBe(true);
  });

  it('a time bucket matches every x inside it, in any local date-time spelling', () => {
    const f = cf('day', 'between 2026-11-01T00:00:00 and 2026-11-02T00:00:00', 'w1', { from: '2026-11-01T00:00:00', to: '2026-11-02T00:00:00' });
    expect(filterMatches(f, '2026-11-01')).toBe(true);
    expect(filterMatches(f, '2026-11-01T23:59:00')).toBe(true);
    expect(filterMatches(f, '2026-11-02T00:00:00')).toBe(false);
    expect(crossHighlight([f], 'w1', 'day').xFiltered).toBe(true);
  });

  it('the map layers name their own x for the click (regions, flows, points, shapes)', () => {
    expect(xFieldOf({ mapLevel: 'regions', regionField: 'state', countryField: 'country' })).toBe('state');
    expect(xFieldOf({ mapLayer: 'flows', fromField: 'from_cc', toField: 'to_cc' })).toBe('from_cc');
    expect(xFieldOf({ mapLayer: 'flows', fromField: 'from_cc', fromLatField: 'a', fromLonField: 'b', toLatField: 'c', toLonField: 'd' })).toBe('a');
    expect(xFieldOf({ latField: 'lat', lonField: 'lon', labelField: 'shop' })).toBe('lat');
    expect(xFieldOf({ mapLayer: 'density', latField: 'lat' })).toBe('lat');
    expect(xFieldOf({ mapLayer: 'shapes', latField: 'lat', labelField: 'zone' })).toBe('zone');
    expect(xFieldOf({ countryField: 'country' })).toBe('country');
  });
});

const show = (C: React.FC<any>, id: string, properties: Record<string, any>, rows: any[]) => {
  q.rows = rows;
  return render(<C component={{ id, type: 'x', content: 'T', properties: { queryName: 'q', ...properties } }} editMode={false} pageId={1} />).container;
};
const opacities = (els: Element[]) => els.map(e => e.getAttribute('opacity'));

describe('the marks', () => {
  it('calendar: the chosen day full, other days muted', () => {
    const c = show(CalendarHeatmapComponent, 'cal', { dateField: 'day', valueField: 'n' }, [
      { day: '2026-11-01', n: 3 },
      { day: '2026-11-02', n: 5 },
      { day: '2026-11-03', n: 1 }
    ]);
    const valued = () => Array.from(c.querySelectorAll('svg[data-export] rect[rx="2"]')).filter(r => r.getAttribute('stroke') === 'none');
    expect(opacities(valued()).every(o => o === null)).toBe(true);
    act(() => setCrossFilters([cf('day', '2026-11-02', 'cal')], { url: false, silent: true }));
    expect(opacities(valued())).toEqual([null, '1', null].map((o, i) => (i === 1 ? '1' : String(MUTED_OPACITY))));
  });

  it('sunburst: the chosen branch and its children full, the other branches muted', () => {
    const c = show(SunburstComponent, 'sb', { levelFields: 'country,product', valueField: 'amount' }, [
      { country: 'US', product: 'p16', amount: 30 },
      { country: 'DE', product: 'p16', amount: 40 }
    ]);
    act(() => setCrossFilters([cf('country', 'US', 'sb')], { url: false, silent: true }));
    const arcs = Array.from(c.querySelectorAll('path[aria-label]'));
    const by = (name: string) => arcs.filter(a => a.getAttribute('aria-label')!.startsWith(`${name}:`)).map(a => Number(a.getAttribute('opacity')));
    expect(by('US')).toEqual([1]);
    expect(by('DE')).toEqual([MUTED_OPACITY]);
    expect(by('p16').sort()).toEqual([MUTED_OPACITY, 1]);
  });

  it('bullet and gantt: the chosen row / bar full', () => {
    const b = show(BulletComponent, 'bu', { labelField: 'l', valueField: 'v' }, [
      { l: 'A', v: 1 },
      { l: 'B', v: 2 }
    ]);
    act(() => setCrossFilters([cf('l', 'B', 'bu')], { url: false, silent: true }));
    expect(opacities(Array.from(b.querySelectorAll('g[aria-label]')))).toEqual([String(MUTED_OPACITY), '1']);
    act(() => resetCrossFilters());
    const g = show(GanttComponent, 'ga', { labelField: 'id', startField: 's', endField: 'e' }, [
      { id: 'X', s: '2026-11-01T10:00:00', e: '2026-11-02T10:00:00' },
      { id: 'Y', s: '2026-11-01T12:00:00', e: '2026-11-03T10:00:00' }
    ]);
    act(() => setCrossFilters([cf('id', 'X', 'ga')], { url: false, silent: true }));
    const bars = Array.from(g.querySelectorAll('g[aria-label]'));
    expect(bars.map(e => [e.getAttribute('aria-label')!.slice(0, 1), e.getAttribute('opacity')])).toEqual([
      ['X', '1'],
      ['Y', String(MUTED_OPACITY)]
    ]);
  });

  it('horizon: other series muted, the chosen time marked with a dashed line', () => {
    const rows = ['00', '01', '02'].flatMap((h, i) => [
      { h: `2026-11-01T${h}:00:00`, s: 'A', v: i },
      { h: `2026-11-01T${h}:00:00`, s: 'B', v: 2 - i }
    ]);
    const c = show(HorizonComponent, 'hz', { timeField: 'h', seriesField: 's', valueFields: 'v' }, rows);
    expect(c.querySelector('[data-crossfilter-x]')).toBeNull();
    act(() => setCrossFilters([cf('h', '2026-11-01T01:00:00', 'hz'), cf('s', 'A', 'hz')], { url: false, silent: true }));
    const groups = Array.from(c.querySelectorAll('svg[data-export] > g[transform]'));
    expect(opacities(groups).sort()).toEqual([String(MUTED_OPACITY), '1'].sort());
    expect(c.querySelectorAll('[data-crossfilter-x] line')).toHaveLength(1);
  });

  it('time-series table: the chosen entity row full, the others muted', () => {
    const rows = [
      { d: '2026-11-01', m: 'shop-a', v: 1 },
      { d: '2026-11-02', m: 'shop-a', v: 2 },
      { d: '2026-11-01', m: 'shop-b', v: 4 },
      { d: '2026-11-02', m: 'shop-b', v: 3 }
    ];
    const c = show(TimeSeriesTableComponent, 'ts', { timeField: 'd', entityField: 'm', valueFields: 'v' }, rows);
    act(() => setCrossFilters([cf('m', 'shop-b', 'ts')], { url: false, silent: true }));
    const trs = Array.from(c.querySelectorAll('tbody tr')) as HTMLElement[];
    expect(trs.map(tr => [tr.textContent!.slice(0, 6), tr.style.opacity])).toEqual(
      expect.arrayContaining([
        ['shop-b', '1'],
        ['shop-a', String(MUTED_OPACITY)]
      ])
    );
  });
});
