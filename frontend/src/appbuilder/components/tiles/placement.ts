import type { Container, ContainerComponent } from '../../types';
import { regionSplit } from '../canvas/layoutEditing';
import { isFreeGrid } from '../../freegrid/model';
import { placeInFreeGrid } from '../../freegrid/placement';

/**
 * Where a new or duplicated tile goes: pure functions that only set the existing position fields (column* or grid*).
 * "After a tile" means beside it if there is room, else a new row below; "at the end" means after the last row's tiles, else a new row.
 */

/** Tiles that show one figure: a quarter of the width is enough. */
const FIGURE_TYPES = new Set(['bignumber', 'stat', 'bullet']);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const int = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback);

let counter = 0;
/** A fresh tile id in the canvas' style (type, then something unique). */
export const newTileId = (type: string): string => `${type || 'tile'}-${Date.now().toString(36)}${(counter++).toString(36)}`;

export const columnCountOf = (container: Container): number => clamp(int(container.columnCount, 3), 1, 12);

/** How many columns a new tile takes by default: a figure a quarter, everything else half (a table the full width). */
export const defaultSpan = (type: string, columns: number): number => {
  if (FIGURE_TYPES.has(type)) return clamp(Math.round(columns / 4), 1, columns);
  if (type === 'aggrid' || type === 'table' || type === 'timeseriestable') return columns;
  return columns >= 4 ? Math.round(columns / 2) : columns;
};

interface Cell {
  column: number;
  span: number;
  row: number;
  rowSpan: number;
}

const cellOf = (component: ContainerComponent, index: number, columns: number): Cell => {
  const column = clamp(int(component.column, index % columns), 0, columns - 1);
  return {
    column,
    span: clamp(int(component.columnSpan, 1), 1, columns - column),
    row: Math.max(0, int(component.columnRow, index)),
    rowSpan: Math.max(1, int(component.columnRowSpan, 1))
  };
};

/** The widest free run in a row starting at `from` (cells of tiles reaching into that row are taken). */
const freeRunFrom = (cells: Cell[], row: number, from: number, columns: number): number => {
  let run = 0;
  for (let column = from; column < columns; column++) {
    const taken = cells.some(c => row >= c.row && row < c.row + c.rowSpan && column >= c.column && column < c.column + c.span);
    if (taken) break;
    run++;
  }
  return run;
};

/** Put the tile into the "rows" grid: beside the anchor or at the end of the last row, else a new row. */
const placeInRows = (container: Container, tile: ContainerComponent, afterId?: string, region?: { start: number; width: number }): Container => {
  const columns = columnCountOf(container);
  const components = container.components || [];
  const cells = components.map((c, i) => cellOf(c, i, columns));
  const lo = region ? region.start : 0;
  const hi = region ? region.start + region.width : columns;
  const inRegion = (c: Cell) => c.column >= lo && c.column < hi;
  // a duplicate brings its span along, a new tile gets the default for its kind
  const span = clamp(int(tile.columnSpan, defaultSpan(tile.type, hi - lo)), 1, hi - lo);
  const anchorIndex = afterId ? components.findIndex(c => c.id === afterId) : -1;

  if (anchorIndex >= 0) {
    const anchor = cells[anchorIndex];
    const besideFrom = anchor.column + anchor.span;
    const free = besideFrom < hi ? Math.min(freeRunFrom(cells, anchor.row, besideFrom, columns), hi - besideFrom) : 0;
    if (free >= span) {
      return insertAfter(container, { ...tile, column: besideFrom, columnSpan: span, columnRow: anchor.row }, anchorIndex);
    }
    // a new row right below the anchor; what was at or below it moves down one row
    const row = anchor.row + anchor.rowSpan;
    const moved = components.map((c, i) => (cells[i].row >= row && (!region || inRegion(cells[i])) ? { ...c, columnRow: cells[i].row + 1 } : c));
    return insertAfter(
      { ...container, components: moved },
      { ...tile, column: anchor.column + span <= hi ? anchor.column : lo, columnSpan: span, columnRow: row },
      anchorIndex
    );
  }

  const own = cells.filter(c => !region || inRegion(c));
  if (own.length === 0) return append(container, { ...tile, column: lo, columnSpan: span, columnRow: 0 });
  const lastRow = Math.max(...own.map(c => c.row));
  const rowEnd = Math.max(lo, ...own.filter(c => lastRow >= c.row && lastRow < c.row + c.rowSpan).map(c => c.column + c.span));
  const free = rowEnd < hi ? Math.min(freeRunFrom(cells, lastRow, rowEnd, columns), hi - rowEnd) : 0;
  if (free >= span) return append(container, { ...tile, column: rowEnd, columnSpan: span, columnRow: lastRow });
  const nextRow = Math.max(...own.map(c => c.row + c.rowSpan));
  return append(container, { ...tile, column: lo, columnSpan: span, columnRow: nextRow });
};

const append = (container: Container, tile: ContainerComponent): Container => ({ ...container, components: [...(container.components || []), tile] });

const insertAfter = (container: Container, tile: ContainerComponent, index: number): Container => {
  const components = [...(container.components || [])];
  components.splice(index + 1, 0, tile);
  return { ...container, components };
};

/**
 * The container with the tile placed in it. `afterId`: the tile it should follow ("+" between tiles, duplicate);
 * without it the tile goes to the end of the container.
 */
export const placeTile = (container: Container, tile: ContainerComponent, afterId?: string): Container => {
  const layout = container.layoutType || 'absolute-grid';
  const components = container.components || [];
  const anchorIndex = afterId ? components.findIndex(c => c.id === afterId) : -1;
  const anchor = anchorIndex >= 0 ? components[anchorIndex] : undefined;
  // a tile inserted beside another one belongs to the same section tab
  const sectionTab = anchor?.properties?.sectionTab;
  const placedTile = sectionTab && !tile.properties?.sectionTab ? { ...tile, properties: { ...(tile.properties || {}), sectionTab } } : tile;

  if (layout === 'columns') {
    const columns = columnCountOf(container);
    if (container.columnFlow === 'rows') return placeInRows(container, placedTile, afterId);
    if (container.columnFlow === 'regions' && columns > 1) {
      const split = regionSplit(container, columns);
      const primary = !anchor || int(anchor.column, 0) < split;
      return placeInRows(container, placedTile, afterId, primary ? { start: 0, width: split } : { start: split, width: columns - split });
    }
    // stacks: a tile with the anchor's column and span stacks right below it; at the end a full-width stack
    if (anchor) return insertAfter(container, { ...placedTile, column: anchor.column, columnSpan: anchor.columnSpan }, anchorIndex);
    return append(container, { ...placedTile, column: 0, columnSpan: columns });
  }

  if (layout === 'full-width') {
    return anchor ? insertAfter(container, placedTile, anchorIndex) : append(container, placedTile);
  }

  // the free grid: beside the anchor when its row has room, else below it; neighbours make room
  if (isFreeGrid(container)) return placeInFreeGrid(container, placedTile, afterId);

  // the legacy free grid (absolute-grid without freeGrid, the older grid layouts): below everything, or right below the anchor
  const figure = FIGURE_TYPES.has(placedTile.type);
  const width = int(placedTile.gridWidth, figure ? 240 : 480);
  const height = int(placedTile.gridHeight, figure ? 140 : 300);
  const gap = Math.max(8, int(container.snapSize, 16));
  if (anchor) {
    const y = int(anchor.gridY, 0) + int(anchor.gridHeight, 200) + gap;
    return insertAfter(container, { ...placedTile, gridX: int(anchor.gridX, 0), gridY: y, gridWidth: width, gridHeight: height }, anchorIndex);
  }
  const bottom = components.reduce((max, c) => Math.max(max, int(c.gridY, 0) + int(c.gridHeight, 200)), 0);
  return append(container, { ...placedTile, gridX: 0, gridY: components.length ? bottom + gap : 0, gridWidth: width, gridHeight: height });
};

/** Tiles that size themselves to their content (a figure, a table). */
const NATURAL_HEIGHT = new Set(['bignumber', 'stat', 'bullet', 'aggrid', 'table', 'timeseriestable', 'text', 'heading']);

/**
 * Start height for a new tile in a flow section: charts get a chartHeight (without one they render nothing), other
 * drawings a flowHeight. Figures and tables size themselves, and the free grid uses gridHeight.
 */
export const withStartSize = (tile: ContainerComponent, container: Container | null): ContainerComponent => {
  const layout = container?.layoutType || (container ? 'absolute-grid' : 'columns');
  if (layout !== 'columns' && layout !== 'full-width') return tile;
  if (tile.type === 'chart') return tile.properties?.chartHeight ? tile : { ...tile, properties: { ...(tile.properties || {}), chartHeight: '260' } };
  if (NATURAL_HEIGHT.has(tile.type) || tile.flowHeight) return tile;
  return { ...tile, flowHeight: 300 };
};

/** A copy of a tile with a fresh id - every property, events and the query it reads stay. */
export const copyOfTile = (component: ContainerComponent): ContainerComponent => {
  const copy = JSON.parse(JSON.stringify(component)) as ContainerComponent;
  copy.id = newTileId(component.type);
  return copy;
};

/** The container with a copy of the tile placed right after it; null when the tile is not in the container. */
export const duplicateTile = (container: Container, componentId: string): { container: Container; copy: ContainerComponent } | null => {
  const source = (container.components || []).find(c => c.id === componentId);
  if (!source) return null;
  // the copy is placed afresh: its position comes from placeTile, not from the original
  const { column: _c, columnRow: _r, gridX: _x, gridY: _y, ...copy } = copyOfTile(source);
  const placed = placeTile(container, sizedLike(copy, source, container), componentId);
  return { container: placed, copy: placed.components.find(c => c.id === copy.id)! };
};

/** A duplicate keeps the size of its original (same span in a columns row, same pixels in the free grid). */
const sizedLike = (copy: ContainerComponent, source: ContainerComponent, container: Container): ContainerComponent => {
  if ((container.layoutType || 'absolute-grid') === 'columns') return copy;
  return { ...copy, gridWidth: source.gridWidth, gridHeight: source.gridHeight };
};

/** What removing a tile needs to put it back: the container as it was. */
export interface RemovedTile {
  containerId: string;
  component: ContainerComponent;
  index: number;
  gridLayout?: Container['gridLayout'];
}

export const removeTile = (container: Container, componentId: string): { container: Container; removed: RemovedTile } | null => {
  const index = (container.components || []).findIndex(c => c.id === componentId);
  if (index < 0) return null;
  const component = container.components[index];
  const gridLayout = container.gridLayout?.layouts
    ? {
        ...container.gridLayout,
        layouts: Object.fromEntries(Object.entries(container.gridLayout.layouts).map(([k, list]) => [k, list.filter(item => item.i !== componentId)]))
      }
    : container.gridLayout;
  return {
    container: {
      ...container,
      components: container.components.filter(c => c.id !== componentId),
      ...(gridLayout !== container.gridLayout ? { gridLayout } : {})
    },
    removed: { containerId: container.id, component, index, gridLayout: container.gridLayout }
  };
};

/** Undo of removeTile: the tile goes back to where it was (unless it is already there again). */
export const restoreTile = (container: Container, removed: RemovedTile): Container => {
  if ((container.components || []).some(c => c.id === removed.component.id)) return container;
  const components = [...(container.components || [])];
  components.splice(clamp(removed.index, 0, components.length), 0, removed.component);
  return { ...container, components, ...(removed.gridLayout !== undefined ? { gridLayout: removed.gridLayout } : {}) };
};
