/**
 * The shared parts of the extended chart family: options defaults, the point event
 * (same contract as the chart widget), answer column roles, colour scales.
 */
import { columnsOf, fieldOr, formatOf, hierarchyColumns, listOf } from '../columns';
import { vizOptions, intProp } from '../options';
import { emitPoint, pointDetail } from '../point';
import { categoryColor, mixColor, sequentialScale } from '../colors';
import { dayKey, dayNumber, keyOfDay, weekdayOf } from '../time';
import { aggregate, valueText } from '../format';
import { getVizTheme } from '../../../viz/theme';
import { resetStableColors } from '../../../viz/stableColors';
import { CHART_POINT_EVENT } from '../../chart/pointClick';

const COLS = [
  { name: 'day', role: 'x' },
  { name: 'tenant', role: 'group' },
  { name: 'product', role: 'group' },
  { name: 'orders', role: 'metric', format: 'integer', label: 'Orders' },
  { name: 'orders__prev_1w', role: 'compare', metric: 'orders' }
];

describe('options', () => {
  it('new family defaults: export on, colour by value, no click, no summary line', () => {
    expect(vizOptions({})).toEqual({ pointClick: '', pointParam: '', exportMenu: true, stableColors: true, showSummary: false });
    expect(vizOptions({ exportMenu: 'false', colorScheme: 'position', pointClick: 'bogus' })).toMatchObject({
      exportMenu: false,
      stableColors: false,
      pointClick: ''
    });
    expect(intProp('12', 5, 3, 9)).toBe(9);
    expect(intProp('x', 5, 3, 9)).toBe(5);
  });
});

describe('answer columns', () => {
  it('finds fields by role, the configured field wins', () => {
    expect(columnsOf({ chart: { columns: COLS } })).toHaveLength(5);
    expect(columnsOf({ data: [] })).toEqual([]);
    expect(fieldOr('', COLS, 'group', 1)).toBe('product');
    expect(fieldOr(' own ', COLS, 'group', 1)).toBe('own');
    expect(fieldOr('', COLS, 'metric', 3, 'fallback')).toBe('fallback');
    expect(hierarchyColumns(COLS)).toEqual(['day', 'tenant', 'product']);
    expect(formatOf(COLS, 'orders')).toBe('integer');
    expect(formatOf(COLS, 'orders', 'percent')).toBe('percent');
    expect(listOf(' a, ,b ')).toEqual(['a', 'b']);
  });
});

describe('point event', () => {
  it('is null without pointClick and carries the v1 contract with it', () => {
    expect(pointDetail(vizOptions({}), { componentId: 'w', chartType: 'x', x: 1 })).toBeNull();
    const d = pointDetail(vizOptions({ pointClick: 'drill' }), {
      componentId: 'w',
      pageId: 3,
      queryName: 'q',
      chartType: 'sunburst',
      x: 'US',
      groups: { product: 'p16' },
      value: 4
    });
    expect(d).toEqual({
      version: 1,
      componentId: 'w',
      pageId: 3,
      queryName: 'q',
      intent: 'drill',
      point: { x: 'US', groups: { product: 'p16' } },
      series: null,
      value: 4,
      row: {},
      chartType: 'sunburst'
    });
  });

  it('select announces the page selection, param writes the page parameter', () => {
    const seen: any[] = [];
    const on = (e: any) => seen.push(e.detail);
    document.addEventListener(CHART_POINT_EVENT, on);
    emitPoint(vizOptions({ pointClick: 'select' }), { componentId: 'w1', chartType: 'bullet', x: 'Tenant A', row: { tenant: 'Tenant A' } });
    expect((window as any).capiscoSelectedRow).toEqual({ tenant: 'Tenant A' });
    emitPoint(vizOptions({ pointClick: 'param', pointParam: 'day' }), { componentId: 'w1', chartType: 'calendarheatmap', x: '2026-11-01T00:00:00' });
    document.removeEventListener(CHART_POINT_EVENT, on);
    expect(seen.map(s => s.intent)).toEqual(['select', 'param']);
  });
});

describe('colours', () => {
  const light = getVizTheme('light');
  const dark = getVizTheme('dark');
  it('quantises a single-hue ramp into classes with edges, in both modes', () => {
    const s = sequentialScale(light, [0, 50, 100], 5);
    expect(s.edges).toEqual([0, 20, 40, 60, 80, 100]);
    expect(s.color(0)).toBe(s.swatches[0]);
    expect(s.color(100)).toBe(s.swatches[4]);
    expect(new Set(s.swatches).size).toBe(5);
    // dark mode: the darkest class sits next to the dark surface
    expect(sequentialScale(dark, [0, 1], 5).swatches[0]).toBe(dark.sequential[1]);
  });

  it('the same value gets the same colour across widgets of a page', () => {
    resetStableColors();
    const a = categoryColor(light, 'Tenant A', 3, true, 7);
    expect(categoryColor(light, 'Tenant A', 0, true, 7)).toBe(a);
    expect(categoryColor(light, 'x', 2, false)).toBe(light.categorical[2]);
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});

describe('time and values', () => {
  it('reads the calendar day from the text and counts days without zones', () => {
    expect(dayKey('2026-10-25T23:30:00')).toBe('2026-10-25');
    expect(keyOfDay(dayNumber('2026-02-28') + 1)).toBe('2026-03-01');
    expect(weekdayOf(dayNumber('2026-11-02'))).toBe(0);
    expect(aggregate([1, 2, 3], 3, 'avg')).toBe(2);
    expect(aggregate([], 0, 'sum')).toBeNull();
    expect(valueText(0.125, 'percent')).toBe('12.5%');
    expect(valueText(null)).toBe('-');
  });
});
