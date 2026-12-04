import { useSyncExternalStore } from 'react';

/**
 * The one drag or resize in progress on the page, so a tile can move from one section into another: the source section
 * lets it follow the pointer, the one under the pointer previews the landing place. Nothing is stored until the pointer
 * is released.
 */
export interface DragSession {
  kind: 'move' | 'resize';
  /** section the tile comes from */
  sourceId: string;
  /** the slot dragged (its first tile's id) and every tile on that place */
  slotId: string;
  memberIds: string[];
  /** size in grid units (a resize changes it) */
  w: number;
  h: number;
  /** where the pointer went down and is now (client px) */
  start: { x: number; y: number };
  pointer: { x: number; y: number };
  /** section under the pointer and the cell there (null: over nothing that takes the tile - it goes back) */
  targetId: string | null;
  cell: { x: number; y: number } | null;
  /** over a section's title bar: the tile goes to the end of that section */
  toEnd: boolean;
}

let session: DragSession | null = null;
const listeners = new Set<() => void>();

export const getSession = () => session;

export const setSession = (next: DragSession | null) => {
  session = next;
  listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const useDragSession = (): DragSession | null => useSyncExternalStore(subscribe, getSession, getSession);
