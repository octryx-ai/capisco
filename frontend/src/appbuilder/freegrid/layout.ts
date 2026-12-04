import type { GridItem } from './model';

/**
 * How tiles make room, as pure functions shared by drag, resize, arrow keys and insertion: the moved tile goes where it
 * was put and anything it would cover moves down, so nothing overlaps or leaves the columns. "Fill up" sections then
 * let every tile rise as far as possible, ordering the moved tile by where it was dropped relative to its neighbour's
 * top edge.
 */

export interface ArrangeOptions {
  columns: number;
  /** tiles rise into free space above them */
  fillUp: boolean;
  /** the tile just moved: where it is put wins; ties in the order go its direction */
  movedId?: string;
  /** the moved tile's direction - down puts it after a tile with the same top, up (default) before */
  direction?: 'up' | 'down';
  /** fewest rows a tile may have */
  minRows?: number;
}

export const overlaps = (a: GridItem, b: GridItem) => a.id !== b.id && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The first pair of tiles that overlap, null when none do. */
export const firstOverlap = (items: GridItem[]): [GridItem, GridItem] | null => {
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (overlaps(items[i], items[j])) return [items[i], items[j]];
  return null;
};

const clampToColumns = (item: GridItem, columns: number, minRows: number): GridItem => {
  const w = Math.min(columns, Math.max(1, Math.round(item.w)));
  return {
    ...item,
    w,
    x: Math.min(columns - w, Math.max(0, Math.round(item.x))),
    y: Math.max(0, Math.round(item.y)),
    h: Math.max(minRows, Math.round(item.h))
  };
};

/** Lowest top at or below `from` where the tile covers none of the placed ones. */
const pushDown = (item: GridItem, placed: GridItem[]): GridItem => {
  let current = item;
  for (;;) {
    const hits = placed.filter(p => overlaps(current, p));
    if (hits.length === 0) return current;
    current = { ...current, y: Math.max(...hits.map(p => p.y + p.h)) };
  }
};

/** Rise step by step while nothing placed is in the way, then settle below what it covers. */
const rise = (item: GridItem, placed: GridItem[]): GridItem => {
  let current = item;
  while (current.y > 0 && !placed.some(p => overlaps({ ...current, y: current.y - 1 }, p))) current = { ...current, y: current.y - 1 };
  return pushDown(current, placed);
};

/** The cells with every overlap resolved (see the top). Order of the result = order of the input. */
export const arrange = (items: GridItem[], options: ArrangeOptions): GridItem[] => {
  const min = options.minRows ?? 1;
  const cells = items.map(item => clampToColumns(item, options.columns, min));
  const moved = options.movedId ? cells.find(c => c.id === options.movedId) : undefined;
  const placed: GridItem[] = [];
  if (options.fillUp) {
    const down = options.direction === 'down';
    const order = [...cells].sort((a, b) => {
      if (a.y !== b.y) return a.y - b.y;
      if (moved && (a.id === moved.id || b.id === moved.id)) return (a.id === moved.id) === down ? 1 : -1;
      return a.x - b.x;
    });
    for (const cell of order) placed.push(rise(cell, placed));
  } else {
    // the moved tile stays exactly where it was put; the others keep their place unless they would cover it
    if (moved) placed.push(moved);
    for (const cell of [...cells].sort((a, b) => a.y - b.y || a.x - b.x)) {
      if (moved && cell.id === moved.id) continue;
      placed.push(pushDown(cell, placed));
    }
  }
  const byId = new Map(placed.map(p => [p.id, p]));
  return cells.map(c => byId.get(c.id)!);
};

/** The tile moved to (x, y); neighbours make room. */
export const moveItem = (items: GridItem[], id: string, x: number, y: number, options: Omit<ArrangeOptions, 'movedId'>): GridItem[] => {
  const current = items.find(i => i.id === id);
  if (!current) return items;
  const direction = options.direction ?? (y > current.y ? 'down' : 'up');
  return arrange(
    items.map(i => (i.id === id ? { ...i, x, y } : i)),
    { ...options, movedId: id, direction }
  );
};

/** The tile resized to w x h from its top-left corner; neighbours make room. */
export const resizeItem = (items: GridItem[], id: string, w: number, h: number, options: Omit<ArrangeOptions, 'movedId'>): GridItem[] => {
  const current = items.find(i => i.id === id);
  if (!current) return items;
  const width = Math.min(options.columns - current.x, Math.max(1, Math.round(w)));
  return arrange(
    items.map(i => (i.id === id ? { ...i, w: width, h } : i)),
    { ...options, movedId: id, direction: 'up' }
  );
};

/**
 * Arrow keys on a focused tile: left/right move one column; up/down move one step - with "fill up" past the next
 * tile above or below it (rows close up anyway, so a step into free space would snap back).
 */
export const nudgeItem = (
  items: GridItem[],
  id: string,
  key: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown',
  step: number,
  options: Omit<ArrangeOptions, 'movedId' | 'direction'>
): GridItem[] => {
  const current = items.find(i => i.id === id);
  if (!current) return items;
  if (key === 'ArrowLeft' || key === 'ArrowRight')
    return moveItem(items, id, current.x + (key === 'ArrowLeft' ? -1 : 1), current.y, { ...options, direction: 'up' });
  const down = key === 'ArrowDown';
  if (!options.fillUp) return moveItem(items, id, current.x, Math.max(0, current.y + (down ? step : -step)), { ...options, direction: down ? 'down' : 'up' });
  const beside = (i: GridItem) => i.id !== id && i.x < current.x + current.w && current.x < i.x + i.w;
  const neighbour = down
    ? items.filter(i => beside(i) && i.y >= current.y + current.h).sort((a, b) => a.y - b.y)[0]
    : items.filter(i => beside(i) && i.y + i.h <= current.y).sort((a, b) => b.y - a.y)[0];
  if (!neighbour) return items;
  return moveItem(items, id, current.x, neighbour.y, { ...options, direction: down ? 'down' : 'up' });
};

/** Shift + arrow keys: right/left one column wider/narrower, down/up `step` rows higher/lower. */
export const growItem = (
  items: GridItem[],
  id: string,
  key: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown',
  step: number,
  options: Omit<ArrangeOptions, 'movedId' | 'direction'>
): GridItem[] => {
  const current = items.find(i => i.id === id);
  if (!current) return items;
  const w = current.w + (key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0);
  const h = current.h + (key === 'ArrowDown' ? step : key === 'ArrowUp' ? -step : 0);
  return resizeItem(items, id, w, Math.max(options.minRows ?? 1, h), options);
};

/** Where a new tile goes: beside the anchor when its row has room, else right below it; at the end without one. */
export const placeNew = (
  items: GridItem[],
  item: Omit<GridItem, 'x' | 'y'>,
  anchorId: string | undefined,
  options: Omit<ArrangeOptions, 'movedId' | 'direction'>
): GridItem[] => {
  const w = Math.min(options.columns, Math.max(1, item.w));
  const fits = (x: number, y: number) => x >= 0 && x + w <= options.columns && !items.some(i => overlaps({ ...item, w, x, y }, i));
  const anchor = anchorId ? items.find(i => i.id === anchorId) : undefined;
  let spot: { x: number; y: number };
  if (anchor) {
    spot = fits(anchor.x + anchor.w, anchor.y)
      ? { x: anchor.x + anchor.w, y: anchor.y }
      : { x: anchor.x + w <= options.columns ? anchor.x : 0, y: anchor.y + anchor.h };
  } else {
    const bottom = items.reduce((max, i) => Math.max(max, i.y + i.h), 0);
    const lastTop = items.reduce((max, i) => Math.max(max, i.y), -1);
    const lastRow = items.filter(i => i.y === lastTop);
    const rowEnd = lastRow.reduce((max, i) => Math.max(max, i.x + i.w), 0);
    spot = lastRow.length && fits(rowEnd, lastTop) ? { x: rowEnd, y: lastTop } : { x: 0, y: bottom };
  }
  const added = { ...item, w, ...spot } as GridItem;
  return arrange([...items, added], { ...options, movedId: added.id, direction: 'up' });
};
