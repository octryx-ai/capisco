/**
 * The geometry rules of the styled event timeline: which style a page gets,
 * lane order, marker size by amount, bundling inside a lane, value pills by
 * priority, the density strip, bundles that never hide a critical event, and the
 * minimap window.
 */
import {
  assignLanes, bucketMarkers, bundleSummary, densityBins, dragMinimap, MAX_LANES, markerSizer, minimapExtent, minimapWindow, OTHER_LANE,
  placeByPriority, timelineStyleName, topValues
} from '../styleModel';
import { categoryLooks, statusLevel } from '../look/tokens';
import { getVizTheme } from '../../../viz/theme';

test('a page without the key (or with an unknown value) keeps the classic drawing', () => {
  expect(timelineStyleName(undefined)).toBe('classic');
  expect(timelineStyleName('fancy')).toBe('classic');
  expect(timelineStyleName(' Lanes ')).toBe('lanes');
});

describe('lanes', () => {
  const levelOf = (v: string) => statusLevel(v);
  test('calm lanes on top, critical nearest the axis, empty value last; counts per lane', () => {
    const { lanes, laneOf } = assignLanes(['Blocked', 'Approved', '', 'Pending', 'Approved', 'Blocked', 'Blocked'], { levelOf });
    expect(lanes.map(l => l.key)).toEqual(['Approved', 'Pending', 'Blocked', '']);
    expect(lanes.map(l => l.count)).toEqual([2, 1, 3, 1]);
    expect(laneOf('Blocked')).toBe(2);
  });
  test('a configured order wins (case-insensitive), the rest follows by level', () => {
    const { lanes } = assignLanes(['Approved', 'Pending', 'Blocked', 'Delayed'], { levelOf, order: ['blocked', ' approved'] });
    expect(lanes.map(l => l.key)).toEqual(['Blocked', 'Approved', 'Pending', 'Delayed']);
  });
  test('more values than lanes: the rarest share one "other" lane that carries their worst level', () => {
    const values = Array.from({ length: 20 }, (_, i) => Array(20 - i).fill(`v${i}`)).flat();
    values.push('blocked');
    const { lanes, laneOf } = assignLanes(values, { levelOf, otherLabel: 'Other' });
    expect(lanes).toHaveLength(MAX_LANES);
    expect(lanes[lanes.length - 1].key).toBe(OTHER_LANE);
    expect(lanes[lanes.length - 1].level).toBe('critical');
    expect(laneOf('blocked')).toBe(lanes.length - 1);
    expect(lanes.reduce((n, l) => n + l.count, 0)).toBe(values.length);
  });
});

describe('marker size', () => {
  test('grows with the amount (area), stays within bounds; no amount = smallest', () => {
    const size = markerSizer([10, 100, 400], { min: 6, max: 16 });
    expect(size(400)).toBeCloseTo(16);
    expect(size(100)).toBeCloseTo(6 + 10 * 0.5);
    expect(size(10)).toBeGreaterThan(6);
    expect(size(10)).toBeLessThan(size(100));
    [null, undefined, 0, -5, NaN].forEach(v => expect(size(v as any)).toBe(6));
    expect(size(10_000)).toBe(16);
  });
  test('one outlier does not shrink everything else (scale ends at the 98th percentile)', () => {
    const values = [...Array.from({ length: 99 }, (_, i) => 50 + i), 100_000];
    const size = markerSizer(values, { min: 6, max: 16 });
    expect(size(140)).toBeGreaterThan(15);
    expect(size(100_000)).toBe(16);
  });
});

test('markers that would sit on each other are bundled per lane only, drawn as big as the biggest', () => {
  const buckets = bucketMarkers([
    { id: 'a', x: 100, lane: 0, size: 6 }, { id: 'b', x: 102, lane: 0, size: 12 }, { id: 'c', x: 101, lane: 1, size: 7 }, { id: 'd', x: 140, lane: 0, size: 6 }
  ], 6);
  expect(buckets).toHaveLength(3);
  const first = buckets.find(b => b.items.length === 2)!;
  expect(first.items.map(i => i.id).sort()).toEqual(['a', 'b']);
  expect(first.size).toBe(12);
  expect(first.x).toBe(102);
  expect(first.id).toBe('cluster:a');
  expect(buckets.find(b => b.lane === 1)!.items.map(i => i.id)).toEqual(['c']);
});

test('value pills: the most important first, never touching another pill of the same lane', () => {
  const placed = placeByPriority([
    { id: 'small', x: 100, width: 60, group: 0, priority: 5 },
    { id: 'big', x: 120, width: 60, group: 0, priority: 900 },
    { id: 'otherLane', x: 110, width: 60, group: 1, priority: 1 },
    { id: 'far', x: 400, width: 60, group: 0, priority: 2 }
  ], { gap: 4 });
  expect([...placed.keys()].sort()).toEqual(['big', 'far', 'otherLane']);
  expect(topValues([{ id: 'a', value: 3, time: 1 }, { id: 'b', value: 9, time: 2 }, { id: 'c', value: null, time: 3 }, { id: 'd', value: 9, time: 0 }], 2))
    .toEqual(new Set(['d', 'b']));
});

test('density strip counts per slice and the critical share', () => {
  const bins = densityBins([{ time: 0 }, { time: 5, critical: true }, { time: 99 }, { time: 100, critical: true }, { time: 150 }], 0, 100, 4);
  expect(bins.map(b => b.count)).toEqual([2, 0, 0, 2]);
  expect(bins.map(b => b.critical)).toEqual([1, 0, 0, 1]);
});

test('a bundle with one critical event is a critical bundle', () => {
  const s = bundleSummary(['good', 'good', 'critical', 'warning']);
  expect(s).toEqual({ count: 4, worst: 'critical', byLevel: { good: 2, mark: 0, warning: 1, critical: 1 } });
});

test('minimap: the window shows the view inside the extent, dragging moves or resizes it', () => {
  expect(minimapWindow([0, 1000], [250, 500], 400)).toEqual({ x: 100, w: 100 });
  expect(minimapWindow([0, 1000], [999, 1000], 400, 8)).toEqual({ x: 392, w: 8 });
  expect(dragMinimap([0, 1000], [250, 500], 400, 'move', 40)).toEqual([350, 600]);
  expect(dragMinimap([0, 1000], [250, 500], 400, 'start', 400, 10)).toEqual([490, 500]);
  expect(dragMinimap([0, 1000], [250, 500], 400, 'end', -400, 10)).toEqual([250, 260]);
  const extent = minimapExtent([10 * 3_600_000, 20 * 3_600_000], [0, 1]);
  expect(extent[0]).toBeLessThanOrEqual(0);
  expect(extent[1]).toBeGreaterThan(20 * 3_600_000);
});

test('category looks: status words pick shape and house colour, an explicit colour wins, others take a toned palette slot', () => {
  const theme = getVizTheme('light');
  const looks = categoryLooks(['Approved', 'Delayed', 'Blocked', 'Pending', 'Severe'],
    c => (c === 'Severe' ? { color: '#7a2ea0', label: 'Severe!' } : undefined), theme, i => theme.categorical[i]);
  expect(looks.get('Approved')).toMatchObject({ level: 'good', color: theme.status.good });
  expect(looks.get('Delayed')).toMatchObject({ level: 'warning', color: theme.status.warning });
  expect(looks.get('Blocked')).toMatchObject({ level: 'critical', color: theme.status.critical });
  expect(looks.get('Pending')!.level).toBe('warning');
  expect(looks.get('Severe')).toMatchObject({ level: 'critical', color: '#7a2ea0', label: 'Severe!' });
  const other = categoryLooks(['Channel A'], () => undefined, theme, i => theme.categorical[i]).get('Channel A')!;
  expect(other.level).toBe('mark');
  expect(other.color).not.toBe(theme.categorical[0]);
});
