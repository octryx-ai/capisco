import type { ContainerComponent } from '../types';
import { groupBySamePlace } from '../components/tiles/conditional';
import type { GridItem } from './model';

/**
 * A slot is one place in the grid: usually one tile, several when tiles share exactly the same cell as alternatives
 * picked by a condition. The editor moves and resizes a slot as one and shows one of its tiles at a time.
 */
export interface Slot { id: string; members: ContainerComponent[]; item: GridItem }

export const slotsOf = (components: ContainerComponent[], items: GridItem[]): Slot[] => {
  const cellOf = new Map(items.map(i => [i.id, i]));
  const placed = components.filter(c => cellOf.has(c.id));
  return groupBySamePlace(placed, c => {
    const i = cellOf.get(c.id)!;
    return `${i.x}:${i.y}:${i.w}:${i.h}`;
  }).map(members => ({ id: members[0].id, members, item: { ...cellOf.get(members[0].id)!, id: members[0].id } }));
};

/** Every member of a slot gets the slot's cell. */
export const memberItems = (slots: Slot[], slotItems: GridItem[]): GridItem[] => {
  const byId = new Map(slotItems.map(i => [i.id, i]));
  return slots.flatMap(slot => {
    const cell = byId.get(slot.id) ?? slot.item;
    return slot.members.map(m => ({ ...cell, id: m.id }));
  });
};
