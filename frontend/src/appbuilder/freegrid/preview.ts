import type { Container } from '../types';
import type { DragSession } from './dragSession';
import { arrange, moveItem, placeNew, resizeItem, type ArrangeOptions } from './layout';
import { fillsUp, freeGridOf, itemsOf, minRows, withItems, type FreeGridConfig, type GridItem } from './model';
import { memberItems, slotsOf, type Slot } from './slots';

/** A section's slots and their cells, and the options its tiles make room by. */
export interface SectionGrid {
  grid: FreeGridConfig;
  slots: Slot[];
  items: GridItem[];
  options: Omit<ArrangeOptions, 'movedId' | 'direction'>;
}

export const sectionGrid = (container: Container): SectionGrid => {
  const grid = freeGridOf(container);
  const slots = slotsOf(container.components || [], itemsOf(container.components || [], grid));
  return { grid, slots, items: slots.map(s => s.item), options: { columns: grid.columns, fillUp: fillsUp(container), minRows: minRows(grid) } };
};

/** The dragged slot's size in another section's units (columns and rows may differ). */
const sizeIn = (session: DragSession, from: FreeGridConfig, to: FreeGridConfig) => ({
  w: Math.min(to.columns, Math.max(1, Math.round((session.w * to.columns) / from.columns))),
  h: Math.max(1, Math.round((session.h * from.rowHeight) / to.rowHeight))
});

/**
 * Where this section's slots are while the session runs (null: the session does not concern it). The dragged slot
 * is in the result at the cell it would land on.
 */
export const previewItems = (container: Container, session: DragSession, source: Container | undefined): GridItem[] | null => {
  const own = sectionGrid(container);
  const isSource = container.id === session.sourceId;
  if (session.kind === 'resize') return isSource ? resizeItem(own.items, session.slotId, session.w, session.h, own.options) : null;
  if (isSource && (session.targetId === container.id || session.targetId === null)) {
    if (!session.cell || session.targetId === null) return own.items;
    return moveItem(own.items, session.slotId, session.cell.x, session.cell.y, own.options);
  }
  if (isSource)
    return arrange(
      own.items.filter(i => i.id !== session.slotId),
      own.options
    );
  if (session.targetId !== container.id || !source) return null;
  const size = sizeIn(session, freeGridOf(source), own.grid);
  if (session.toEnd || !session.cell) return placeNew(own.items, { id: session.slotId, ...size }, undefined, own.options);
  return arrange([...own.items, { id: session.slotId, ...size, x: session.cell.x, y: session.cell.y }], {
    ...own.options,
    movedId: session.slotId,
    direction: 'up'
  });
};

/** The page's sections after the session ended - one change for the history; null when nothing moved. */
export const commitSession = (containers: Container[], session: DragSession): Container[] | null => {
  const source = containers.find(c => c.id === session.sourceId);
  if (!source || (session.targetId === null && session.kind === 'move')) return null;
  const sourceGrid = sectionGrid(source);
  const sourcePreview = previewItems(source, session, source);
  if (!sourcePreview) return null;
  const sameSection = session.kind === 'resize' || session.targetId === source.id;
  if (sameSection) {
    const components = withItems(source.components, memberItems(sourceGrid.slots, sourcePreview), sourceGrid.grid);
    if (components.every((c, i) => c === source.components[i])) return null;
    return containers.map(c => (c.id === source.id ? { ...source, components } : c));
  }
  const target = containers.find(c => c.id === session.targetId);
  if (!target) return null;
  const targetPreview = previewItems(target, session, source);
  if (!targetPreview) return null;
  const targetGrid = sectionGrid(target);
  const moving = source.components.filter(c => session.memberIds.includes(c.id));
  const stays = source.components.filter(c => !session.memberIds.includes(c.id));
  const remainingSlots = sourceGrid.slots.filter(s => s.id !== session.slotId);
  const sourceComponents = withItems(stays, memberItems(remainingSlots, sourcePreview), sourceGrid.grid);
  const landed = targetPreview.find(i => i.id === session.slotId)!;
  const movedSlot: Slot = { id: session.slotId, members: moving, item: landed };
  // moved tiles take their cell in the target's own units; a stored place of the old section means nothing there
  const arriving = moving.map(({ gridX: _x, gridY: _y, gridWidth: _w, gridHeight: _h, ...rest }) => rest);
  const targetComponents = withItems([...target.components, ...arriving], memberItems([...targetGrid.slots, movedSlot], targetPreview), targetGrid.grid);
  return containers.map(c =>
    c.id === source.id ? { ...source, components: sourceComponents } : c.id === target.id ? { ...target, components: targetComponents } : c
  );
};
