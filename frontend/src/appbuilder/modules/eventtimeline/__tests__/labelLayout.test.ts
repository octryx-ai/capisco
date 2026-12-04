import { layoutPins, mergeTouching, proximityGroups, stackAlternating, stackLabels, TimelineEvent } from '../labelLayout';

const measure = (text: string) => text.length * 7;
const clusterLabel = (n: number) => `${n} events`;

/** No two label boxes in the same row overlap (with the gap). */
const overlaps = (pins: { row: number; left: number; width: number; label: string }[], gap = 6) => {
  const labelled = pins.filter(p => p.label);
  return labelled.some((a, i) =>
    labelled.some((b, j) => j > i && a.row === b.row && a.left < b.left + b.width + gap - 0.001 && b.left < a.left + a.width + gap - 0.001)
  );
};

let seed = 7;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

test('stacked labels never overlap and go into the first free row', () => {
  const result = stackLabels(
    [
      { id: 'a', x: 100, width: 60 },
      { id: 'b', x: 110, width: 60 },
      { id: 'c', x: 300, width: 60 },
      { id: 'd', x: 120, width: 60 }
    ],
    { maxRows: 5 }
  );
  const rows = Object.fromEntries(result.placed.map(p => [p.id, p.row]));
  expect(rows).toEqual({ a: 0, b: 1, d: 2, c: 0 });
  expect(result.overflow).toEqual([]);
});

test('boxes stay inside the plot at its edges', () => {
  const result = stackLabels(
    [
      { id: 'left', x: 2, width: 80 },
      { id: 'right', x: 998, width: 80 }
    ],
    { maxRows: 2, minX: 0, maxX: 1000 }
  );
  const left = result.placed.find(p => p.id === 'left')!,
    right = result.placed.find(p => p.id === 'right')!;
  expect(left.left).toBe(0);
  expect(right.left + 80).toBe(1000);
});

test('sparse events keep their own pins; only a dense burst is bundled, and every event is accounted for', () => {
  const sparse: TimelineEvent[] = [100, 300, 500, 700].map((x, i) => ({ id: `s${i}`, time: x, x, label: '$12.00', category: 'ok' }));
  const burst: TimelineEvent[] = Array.from({ length: 12 }, (_, i) => ({
    id: `b${i}`,
    time: 900 + i,
    x: 900 + i * 2,
    label: `$${100 + i}.00`,
    category: 'blocked'
  }));
  const { pins, rows, clustered } = layoutPins([...sparse, ...burst], { maxRows: 4, measure, clusterLabel, minX: 0, maxX: 1000 });
  expect(clustered).toBe(true);
  expect(rows).toBeLessThanOrEqual(4);
  expect(overlaps(pins)).toBe(false);
  sparse.forEach(e => expect(pins.find(p => p.id === e.id && !p.cluster)).toBeDefined());
  expect(pins.flatMap(p => p.events.map(e => e.id)).sort()).toEqual([...sparse, ...burst].map(e => e.id).sort());
});

test('without crowding nothing is bundled', () => {
  const events: TimelineEvent[] = [0, 200, 400, 600].map((x, i) => ({ id: `e${i}`, time: x, x, label: 'x', category: '' }));
  const result = layoutPins(events, { maxRows: 1, measure, clusterLabel });
  expect(result.clustered).toBe(false);
  expect(result.pins.every(p => !p.cluster)).toBe(true);
});

test('1500 random events: no overlapping labels, at most maxRows rows, every event kept', () => {
  const events: TimelineEvent[] = Array.from({ length: 1500 }, (_, i) => {
    const x = random() * 1300;
    return { id: `r${i}`, time: x, x, label: `€${Math.round(random() * 9000) / 10}`, category: i % 3 ? 'a' : 'b' };
  });
  const started = Date.now();
  const { pins, rows } = layoutPins(events, { maxRows: 6, measure, clusterLabel, minX: 0, maxX: 1300 });
  expect(Date.now() - started).toBeLessThan(2000);
  expect(rows).toBeLessThanOrEqual(6);
  expect(overlaps(pins)).toBe(false);
  expect(pins.reduce((n, p) => n + p.events.length, 0)).toBe(1500);
  expect(pins.length).toBeLessThan(400);
});

describe('both sides of the axis (track and card styles)', () => {
  const sideOverlaps = (placed: { id: string; row: number; left: number; side?: string }[], width: (id: string) => number, gap = 6) =>
    placed.some((a, i) =>
      placed.some(
        (b, j) => j > i && a.side === b.side && a.row === b.row && a.left < b.left + width(b.id) + gap - 0.001 && b.left < a.left + width(a.id) + gap - 0.001
      )
    );

  test('sparse labels take turns above and below; crowded ones fill the nearest free row on either side', () => {
    const sparse = stackAlternating(
      [0, 200, 400, 600].map((x, i) => ({ id: `s${i}`, x, width: 50 })),
      { maxRows: 2 }
    );
    expect(sparse.placed.map(p => p.side)).toEqual(['above', 'below', 'above', 'below']);
    expect(sparse.placed.every(p => p.row === 0)).toBe(true);
    const crowded = stackAlternating(
      [100, 105, 110, 115].map((x, i) => ({ id: `c${i}`, x, width: 50 })),
      { maxRows: 2 }
    );
    expect(crowded.placed.map(p => `${p.side}${p.row}`)).toEqual(['above0', 'below0', 'above1', 'below1']);
    const full = stackAlternating(
      [100, 105, 110, 115, 120].map((x, i) => ({ id: `f${i}`, x, width: 50 })),
      { maxRows: 2 }
    );
    expect(full.overflow).toEqual(['f4']);
    expect(full.above).toBe(2);
    expect(full.below).toBe(2);
  });

  test('1500 random events with discs: bundles where discs would touch, no overlapping pills per side, every event kept', () => {
    let s = 3;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    const events: TimelineEvent[] = Array.from({ length: 1500 }, (_, i) => {
      const x = rnd() * 1300;
      return { id: `e${i}`, time: x, x, label: `$${Math.round(rnd() * 900)}.00`, category: 'a' };
    });
    const started = Date.now();
    const result = layoutPins(events, { maxRows: 3, measure, clusterLabel: () => '', minX: 0, maxX: 1300, alternate: true, minSpacing: 26, padding: 16 });
    expect(Date.now() - started).toBeLessThan(2000);
    expect(result.rowsAbove).toBeLessThanOrEqual(3);
    expect(result.rowsBelow).toBeLessThanOrEqual(3);
    expect(result.pins.reduce((n, p) => n + p.events.length, 0)).toBe(1500);
    const singles = result.pins.filter(p => !p.cluster && p.label);
    const widths = new Map(singles.map(p => [p.id, p.width]));
    expect(sideOverlaps(singles, id => widths.get(id)!)).toBe(false);
    // single discs never touch each other
    const xs = result.pins
      .filter(p => !p.cluster)
      .map(p => p.x)
      .sort((a, b) => a - b);
    xs.slice(1).forEach((x, i) => expect(x - xs[i]).toBeGreaterThanOrEqual(13));
    expect(result.pins.length).toBeLessThan(200);
  });

  test('close events start as one bundle, distant ones stay single', () => {
    const groups = proximityGroups(
      [0, 10, 20, 100, 300].map((x, i) => ({ id: `p${i}`, time: x, x, label: 'x', category: '' })),
      26
    );
    expect(groups.map(g => g.length)).toEqual([3, 1, 1]);
    expect(proximityGroups([{ id: 'a', time: 0, x: 0, label: '', category: '' }], 0)).toHaveLength(1);
  });
});

test('count chips and discs on the line never overlap: touching neighbours become one bundle with all their events', () => {
  const ev = (id: string, x: number): TimelineEvent => ({ id, time: x, x, label: 'x', category: '' });
  const pin = (events: TimelineEvent[]) => ({
    id: events.length > 1 ? `cluster:${events[0].id}` : events[0].id,
    x: (events[0].x + events[events.length - 1].x) / 2,
    label: events.length > 1 ? '' : 'x',
    events,
    cluster: events.length > 1,
    row: 0,
    left: 0,
    width: 0
  });
  const pins = [pin([ev('a', 100), ev('b', 110)]), pin([ev('c', 140), ev('d', 150)]), pin([ev('e', 400)])];
  const merged = mergeTouching(pins, p => (p.cluster ? 50 : 24));
  expect(merged.map(p => p.events.map(e => e.id).join(''))).toEqual(['abcd', 'e']);
  expect(merged[0].cluster).toBe(true);
  const spans = merged.map(p => [p.x - (p.cluster ? 25 : 12), p.x + (p.cluster ? 25 : 12)]);
  spans.slice(1).forEach((s, i) => expect(s[0]).toBeGreaterThan(spans[i][1]));
});
