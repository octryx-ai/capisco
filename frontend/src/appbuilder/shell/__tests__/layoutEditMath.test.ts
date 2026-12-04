import { describe, expect, it } from 'vitest';
import { computeAlignmentUpdates } from '../componentAlignment';
import { columnSpanUpdates, distributeColumnUpdates } from '../columnSpanLayout';
import { applyComponentUpdates, resolveSelectedComponents } from '../selectedComponents';

const comp = (id: string, extra: Record<string, unknown> = {}) => ({ id, type: 'text', properties: {}, ...extra }) as any;
const container = (id: string, components: any[], extra: Record<string, unknown> = {}) =>
  ({ id, type: 'container', layoutType: 'grid', components, ...extra }) as any;

describe('resolveSelectedComponents', () => {
  it('drops references to missing containers or components', () => {
    const containers = [container('c1', [comp('a'), comp('b')])];
    const resolved = resolveSelectedComponents(containers, [
      { containerId: 'c1', componentId: 'b' },
      { containerId: 'c1', componentId: 'gone' },
      { containerId: 'nope', componentId: 'a' },
    ] as any);
    expect(resolved.map(r => r.component.id)).toEqual(['b']);
  });
});

describe('applyComponentUpdates', () => {
  it('merges updates and keeps untouched containers identical', () => {
    const untouched = container('c2', [comp('x')]);
    const result = applyComponentUpdates([container('c1', [comp('a'), comp('b')]), untouched], [
      { containerId: 'c1', componentId: 'b', updates: { gridX: 40 } },
    ]);
    expect(result[0].components[1]).toMatchObject({ id: 'b', gridX: 40 });
    expect(result[0].components[0]).toEqual(comp('a'));
    expect(result[1]).toBe(untouched);
  });
});

describe('computeAlignmentUpdates', () => {
  const rects = [
    comp('a', { gridX: 10, gridY: 0, gridWidth: 100, gridHeight: 50 }),
    comp('b', { gridX: 200, gridY: 30, gridWidth: 50, gridHeight: 50 }),
    comp('c', { gridX: 400, gridY: 90, gridWidth: 100, gridHeight: 20 }),
  ];
  const containers = [container('c1', rects, { snapSize: 10 })];
  const selected = rects.map(component => ({ component, containerId: 'c1' }));

  it('aligns left edges to the snapped minimum', () => {
    expect(computeAlignmentUpdates(containers, selected, 'left').map(u => u.updates)).toEqual([
      { gridX: 10 }, { gridX: 10 }, { gridX: 10 },
    ]);
  });

  it('aligns bottom edges to the lowest bottom', () => {
    expect(computeAlignmentUpdates(containers, selected, 'bottom').map(u => u.updates.gridY)).toEqual([60, 60, 90]);
  });

  it('spreads three components evenly between the outer ones', () => {
    const updates = computeAlignmentUpdates(containers, selected, 'horizontal-distribute');
    expect(updates.map(u => [u.componentId, u.updates.gridX])).toEqual([['a', 10], ['b', 230], ['c', 400]]);
  });

  it('needs three components to distribute', () => {
    expect(computeAlignmentUpdates(containers, selected.slice(0, 2), 'vertical-distribute')).toEqual([]);
  });
});

describe('column span layout', () => {
  const row = [comp('a', { column: 0 }), comp('b', { column: 4 }), comp('c', { column: 8, columnRow: 1 })];

  it('packs same-row widgets left to right when the span fits', () => {
    const updates = columnSpanUpdates(row, 'c1', 3, 12);
    expect(updates.map(u => [u.componentId, u.updates])).toEqual([
      ['a', { column: 0, columnSpan: 3 }],
      ['b', { column: 3, columnSpan: 3 }],
      ['c', { columnSpan: 3 }],
    ]);
  });

  it('clamps the span to the columns left of each widget when the row does not fit', () => {
    const updates = columnSpanUpdates([comp('a', { column: 0 }), comp('b', { column: 10 })], 'c1', 8, 12);
    expect(updates.map(u => u.updates)).toEqual([{ columnSpan: 8 }, { columnSpan: 2 }]);
  });

  it('distributes the columns evenly, extra columns first', () => {
    const updates = distributeColumnUpdates([comp('a'), comp('b'), comp('c'), comp('d'), comp('e')], 'c1', 12);
    expect(updates.map(u => u.updates)).toEqual([
      { column: 0, columnSpan: 3 },
      { column: 3, columnSpan: 3 },
      { column: 6, columnSpan: 2 },
      { column: 8, columnSpan: 2 },
      { column: 10, columnSpan: 2 },
    ]);
  });
});
