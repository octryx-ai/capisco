import type { ContainerComponent } from '../../types';

/**
 * Tiles shown only under a condition (properties.visibleWhen), often two on one place with the condition picking one.
 * The viewer shows one, but the editor shows all, so it stacks such siblings instead of overlapping them.
 */

export const conditionOf = (component: ContainerComponent): string | null => {
  const when = component.properties?.visibleWhen;
  return typeof when === 'string' && when.trim() !== '' ? when.trim() : null;
};

/** The condition as people read it: without the binding braces. */
export const plainCondition = (when: string): string => when.replace(/^\{\{\s*/, '').replace(/\s*\}\}$/, '').trim();

/**
 * Tiles grouped by the place they take; order kept (first appearance of a place, then the tiles in layout order).
 * A group of more than one is what overlaps in the editor.
 */
export const groupBySamePlace = <T>(items: T[], placeOf: (item: T) => string | null): T[][] => {
  const groups: T[][] = [];
  const byPlace = new Map<string, T[]>();
  for (const item of items) {
    const place = placeOf(item);
    if (place === null) { groups.push([item]); continue; }
    const group = byPlace.get(place);
    if (group) { group.push(item); continue; }
    const fresh = [item];
    byPlace.set(place, fresh);
    groups.push(fresh);
  }
  return groups;
};
