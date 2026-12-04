import type { Container, ContainerComponent } from '../types';

/**
 * The free grid: an `absolute-grid` container marked `freeGrid` whose tiles sit on N columns and fixed-height rows,
 * still stored as gridX/gridY/gridWidth/gridHeight pixels on a 1200 px reference so every writer keeps working. A tile
 * is drawn `gap` smaller than its cell; containers without `freeGrid` keep the pixel-positioned grid.
 */

export const REFERENCE_WIDTH = 1200;
export const DEFAULT_COLUMNS = 24;
export const DEFAULT_ROW_HEIGHT = 10;
export const DEFAULT_GAP = 12;
/** A tile is at least this many columns wide and this many pixels high. */
export const MIN_COLUMNS = 1;
export const MIN_HEIGHT_PX = 40;

export interface FreeGridConfig {
  columns: number;
  rowHeight: number;
  gap: number;
}

/** A tile's cell in grid units: columns x/w, rows y/h. */
export interface GridItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const clampInt = (value: unknown, min: number, max: number, fallback: number) => (finite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback);

export const isFreeGrid = (container: Pick<Container, 'freeGrid' | 'layoutType'> | null | undefined): boolean =>
  !!container &&
  !!container.freeGrid &&
  typeof container.freeGrid === 'object' &&
  (container.layoutType === undefined || container.layoutType === 'absolute-grid');

export const freeGridOf = (container: Pick<Container, 'freeGrid'>): FreeGridConfig => ({
  columns: clampInt(container.freeGrid?.columns, 1, 48, DEFAULT_COLUMNS),
  rowHeight: clampInt(container.freeGrid?.rowHeight, 4, 80, DEFAULT_ROW_HEIGHT),
  gap: clampInt(container.freeGrid?.gap, 0, 48, DEFAULT_GAP)
});

/** Tiles move up into free space (no gaps) - new sections; converted sections keep their rows as they were. */
export const fillsUp = (container: Pick<Container, 'autoCompact'>): boolean => container.autoCompact === 'vertical';

export const minRows = (grid: FreeGridConfig) => Math.max(1, Math.ceil(MIN_HEIGHT_PX / grid.rowHeight));
const colPx = (grid: FreeGridConfig) => REFERENCE_WIDTH / grid.columns;

/** Default size of a tile without one: a figure a quarter, a table the full width, everything else half. */
const FIGURES = new Set(['bignumber', 'stat', 'bullet', 'gauge', 'progress']);
const WIDE = new Set(['aggrid', 'table', 'timeseriestable', 'contentviewtable', 'pivot']);
export const defaultSizeOf = (type: string, grid: FreeGridConfig): { w: number; hPx: number } => {
  if (FIGURES.has(type)) return { w: Math.max(1, Math.round(grid.columns / 4)), hPx: 130 };
  if (type === 'heading' || type === 'divider' || type === 'filterbar') return { w: grid.columns, hPx: 70 };
  if (WIDE.has(type)) return { w: grid.columns, hPx: 340 };
  return { w: Math.max(1, Math.round(grid.columns / 2)), hPx: 300 };
};

/**
 * The tiles' cells as stored, snapped to the grid. Tiles without a stored place (a writer that only lists widgets)
 * flow in reading order after the placed ones, as the legacy grid flowed them.
 */
export const itemsOf = (components: ContainerComponent[], grid: FreeGridConfig): GridItem[] => {
  const unit = colPx(grid);
  const placed: GridItem[] = [];
  const loose: ContainerComponent[] = [];
  for (const c of components) {
    const size = defaultSizeOf(c.type, grid);
    const w = clampInt(finite(c.gridWidth) ? c.gridWidth / unit : undefined, MIN_COLUMNS, grid.columns, size.w);
    const h = Math.max(
      minRows(grid),
      clampInt(finite(c.gridHeight) ? c.gridHeight / grid.rowHeight : undefined, 1, 100000, Math.round(size.hPx / grid.rowHeight))
    );
    if (finite(c.gridX) && finite(c.gridY)) {
      const x = clampInt(c.gridX / unit, 0, grid.columns - w, 0);
      placed.push({ id: c.id, x, y: Math.max(0, Math.round(c.gridY / grid.rowHeight)), w, h });
    } else {
      loose.push(c);
      placed.push({ id: c.id, x: -1, y: -1, w, h });
    }
  }
  if (loose.length === 0) return placed;
  // flow the loose ones: left to right below everything placed, a new row when the width is used up
  let cursorX = 0;
  let rowTop = placed.filter(i => i.x >= 0).reduce((max, i) => Math.max(max, i.y + i.h), 0);
  let rowBottom = rowTop;
  return placed.map(item => {
    if (item.x >= 0) return item;
    if (cursorX + item.w > grid.columns) {
      cursorX = 0;
      rowTop = rowBottom;
    }
    const next = { ...item, x: cursorX, y: rowTop };
    cursorX += item.w;
    rowBottom = Math.max(rowBottom, rowTop + item.h);
    return next;
  });
};

/** The stored pixel fields of a cell (reference width, see the top). */
export const pixelsOf = (
  item: Pick<GridItem, 'x' | 'y' | 'w' | 'h'>,
  grid: FreeGridConfig
): Pick<ContainerComponent, 'gridX' | 'gridY' | 'gridWidth' | 'gridHeight'> => {
  const unit = colPx(grid);
  return {
    gridX: Math.round(item.x * unit),
    gridY: item.y * grid.rowHeight,
    gridWidth: Math.round(item.w * unit),
    gridHeight: item.h * grid.rowHeight
  };
};

/** The components with their cells written back - only tiles whose cell changed get new pixel values. */
export const withItems = (components: ContainerComponent[], items: GridItem[], grid: FreeGridConfig): ContainerComponent[] => {
  const byId = new Map(items.map(i => [i.id, i]));
  const before = new Map(itemsOf(components, grid).map(i => [i.id, i]));
  return components.map(c => {
    const next = byId.get(c.id);
    const prev = before.get(c.id);
    if (!next) return c;
    const stored = finite(c.gridX) && finite(c.gridY) && finite(c.gridWidth) && finite(c.gridHeight);
    if (stored && prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h) return c;
    return { ...c, ...pixelsOf(next, grid) };
  });
};

/** Reading order: top to bottom, then left to right (narrow screens stack the tiles in it). */
export const readingOrder = <T extends Pick<GridItem, 'x' | 'y'>>(items: T[]): T[] => [...items].sort((a, b) => a.y - b.y || a.x - b.x);

export const bottomOf = (items: GridItem[]) => items.reduce((max, i) => Math.max(max, i.y + i.h), 0);
