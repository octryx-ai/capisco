import { describe, expect, it, vi } from 'vitest';
import { buildColumnStacks, responsiveColumnCount, stackGapOf, targetColumnCount } from '../columnStacks';
import { resizeColumnTile } from '../columnTileResize';
import type { Container, ContainerComponent } from '../../../types';

const item = (id: string, patch: Partial<ContainerComponent> = {}): ContainerComponent => ({ id, type: 'heading', ...patch });
const container = (components: ContainerComponent[], patch: Partial<Container> = {}): Container =>
  ({ id: 'cols', type: 'container', layout: 'full', components, ...patch });

describe('column count and gaps', () => {
  it('clamps the target count and falls back to one column when too narrow', () => {
    expect(targetColumnCount(container([]))).toBe(3);
    expect(targetColumnCount(container([], { columnCount: 40 }))).toBe(12);
    expect(responsiveColumnCount(null, 3, 320)).toBe(3);
    expect(responsiveColumnCount(960, 3, 320)).toBe(3);
    expect(responsiveColumnCount(959, 3, 320)).toBe(1);
  });

  it('uses the column gap as stack gap unless a bounded stackGap is set', () => {
    expect(stackGapOf(container([]), 12)).toBe(12);
    expect(stackGapOf(container([], { stackGap: 99 } as Partial<Container>), 12)).toBe(48);
  });
});

describe('buildColumnStacks', () => {
  it('piles tiles with the same start and span into one stack, sorted by start', () => {
    const tiles = [item('a', { column: 2 }), item('b', { column: 0 }), item('c', { column: 2 })];
    const stacks = buildColumnStacks({ container: container(tiles), columns: 3, targetColumns: 3, editMode: false }, tiles, tiles);
    expect(stacks.map(stack => [stack.start, stack.tiles.map(tile => tile.id)])).toEqual([[0, ['b']], [2, ['a', 'c']]]);
  });

  it('stacks everything into one column when narrowed to a single column', () => {
    const tiles = [item('a', { column: 0 }), item('b', { column: 2, columnSpan: 3 })];
    const stacks = buildColumnStacks({ container: container(tiles), columns: 1, targetColumns: 3, editMode: false }, tiles, tiles);
    expect(stacks).toEqual([{ start: 0, spanWidth: 1, tiles }]);
  });

  it('splits "regions" into a primary and a context region', () => {
    const tiles = [item('a', { column: 0 }), item('b', { column: 2 })];
    const regions = container(tiles, { columnFlow: 'regions' } as Partial<Container>);
    const stacks = buildColumnStacks({ container: regions, columns: 3, targetColumns: 3, editMode: true }, tiles, tiles);
    expect(stacks.map(stack => [stack.start, stack.spanWidth, stack.tiles.map(tile => tile.id)])).toEqual([[0, 2, ['a']], [2, 1, ['b']]]);
  });
});

describe('resizeColumnTile', () => {
  it('shrinks the right neighbour in "rows" when a tile widens into it', () => {
    const a = item('a', { column: 0, columnSpan: 1, columnRow: 0 });
    const b = item('b', { column: 1, columnSpan: 2, columnRow: 0 });
    const onUpdateContainer = vi.fn();
    resizeColumnTile({
      container: container([a, b], { columnFlow: 'rows' } as Partial<Container>), component: a, change: { width: 2 },
      regional: false, start: 0, spanWidth: 1, columns: 3, selectedComponentIds: [], onUpdateContainer
    });
    expect(onUpdateContainer).toHaveBeenCalledWith('cols', { components: [{ ...a, columnSpan: 2 }, { ...b, column: 2, columnSpan: 1 }] });
  });

  it('updates only the tile when no batch or neighbour applies', () => {
    const a = item('a');
    const onUpdateComponent = vi.fn();
    resizeColumnTile({
      container: container([a]), component: a, change: { height: 200 },
      regional: false, start: 0, spanWidth: 1, columns: 3, selectedComponentIds: [], onUpdateComponent
    });
    expect(onUpdateComponent).toHaveBeenCalledWith('a', 'cols', { flowHeight: 200, gridHeight: undefined });
  });
});
