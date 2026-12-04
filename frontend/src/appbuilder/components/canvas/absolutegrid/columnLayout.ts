import type { Layout as RGLLayout } from 'react-grid-layout';
import type { ContainerComponent } from '../../../types';
import type { ColumnGeometry } from './absoluteGridTypes';

/** Splits the grid columns into N (max 6) equal columns; null when column mode is off. */
export const computeColumnGeometry = (gridColumns: number, cols: number): ColumnGeometry | null => {
  if (!gridColumns) return null;
  const base = Math.floor(cols / gridColumns);
  const remainder = cols - base * gridColumns;
  const widths: number[] = [];
  const starts: number[] = [];
  let cursor = 0;
  for (let i = 0; i < gridColumns; i++) {
    const w = base + (i < remainder ? 1 : 0);
    starts.push(cursor);
    widths.push(w);
    cursor += w;
  }
  const columnOf = (xUnits: number) => {
    let best = 0;
    for (let i = 1; i < gridColumns; i++) {
      if (Math.abs(starts[i] - xUnits) < Math.abs(starts[best] - xUnits)) best = i;
    }
    return best;
  };
  return { starts, widths, columnOf };
};

/** Forces the layout items onto the columns, or stacks them full width when the columns are stacked. */
export const applyColumnMode = (items: RGLLayout[], geometry: ColumnGeometry, stacked: boolean, cols: number) => {
  if (stacked) {
    const ordered = [...items].sort((a, b) => {
      const ca = geometry.columnOf(a.x);
      const cb = geometry.columnOf(b.x);
      return ca !== cb ? ca - cb : a.y - b.y;
    });
    let cursorY = 0;
    for (const item of ordered) {
      item.x = 0;
      item.w = cols;
      item.y = cursorY;
      cursorY += item.h;
      item.isDraggable = false;
      item.isResizable = false;
    }
    return;
  }
  for (const item of items) {
    const col = geometry.columnOf(item.x);
    item.x = geometry.starts[col];
    item.w = geometry.widths[col];
    // The column width is fixed: resizing may only change the height, else it would push into the next column.
    item.minW = geometry.widths[col];
    item.maxW = geometry.widths[col];
  }
};

/** The column an item is committed to: only the actively dragged one may change column, all others keep their stored one. */
export const committedColumnOf = (
  item: RGLLayout,
  components: ContainerComponent[],
  geometry: ColumnGeometry,
  refColWidth: number,
  movedId?: string
) => {
  const component = components.find(c => c.id === String(item.i));
  const storedXUnits = Math.round((component?.gridX ?? 0) / refColWidth);
  return movedId && String(item.i) === movedId
    ? geometry.columnOf(item.x)
    : geometry.columnOf(storedXUnits);
};

/** Snaps the live items onto their final columns and de-collides each column vertically, keeping deliberate gaps. */
export const snapItemsToColumns = (
  items: RGLLayout[],
  components: ContainerComponent[],
  geometry: ColumnGeometry,
  refColWidth: number,
  movedId?: string
) => {
  const perColumn = new Map<number, RGLLayout[]>();
  for (const item of items) {
    const col = committedColumnOf(item, components, geometry, refColWidth, movedId);
    item.x = geometry.starts[col];
    item.w = geometry.widths[col];
    if (!perColumn.has(col)) perColumn.set(col, []);
    perColumn.get(col)!.push(item);
  }
  perColumn.forEach(columnItems => {
    columnItems.sort((a, b) => a.y - b.y);
    let cursorY = 0;
    for (const item of columnItems) {
      item.y = Math.max(item.y, cursorY);
      cursorY = item.y + item.h;
    }
  });
};
