import type { Container, ContainerComponent } from '../types';
import { placeNew } from './layout';
import { defaultSizeOf, fillsUp, freeGridOf, itemsOf, minRows, withItems } from './model';
import { memberItems, slotsOf } from './slots';

/**
 * A new or duplicated tile in a free-grid section: beside the tile it follows when that row has room, else right
 * below it (what is below moves down); without one at the end. A duplicate keeps its original's size, a new tile
 * gets the size of its kind (a figure a quarter, a table the full width).
 */
export const placeInFreeGrid = (container: Container, tile: ContainerComponent, afterId?: string): Container => {
  const grid = freeGridOf(container);
  const components = container.components || [];
  const slots = slotsOf(components, itemsOf(components, grid));
  const size = defaultSizeOf(tile.type, grid);
  const [sized] = itemsOf(
    [{ ...tile, gridX: undefined, gridY: undefined, gridWidth: tile.gridWidth ?? size.w * (1200 / grid.columns), gridHeight: tile.gridHeight ?? size.hPx }],
    grid
  );
  const anchor = afterId ? slots.find(slot => slot.members.some(member => member.id === afterId)) : undefined;
  const items = placeNew(
    slots.map(s => s.item),
    { id: tile.id, w: sized.w, h: sized.h },
    anchor?.id,
    { columns: grid.columns, fillUp: fillsUp(container), minRows: minRows(grid) }
  );
  const anchorIndex = afterId ? components.findIndex(c => c.id === afterId) : -1;
  const ordered = [...components];
  ordered.splice(anchorIndex >= 0 ? anchorIndex + 1 : ordered.length, 0, tile);
  const placed = withItems(ordered, memberItems([...slots, { id: tile.id, members: [tile], item: sized }], items), grid);
  return { ...container, components: placed };
};
