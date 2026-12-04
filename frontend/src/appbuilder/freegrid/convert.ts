import type { Container, ContainerComponent } from '../types';
import { parseSectionTabs } from '../components/canvas/sectionTabs';
import { groupBySamePlace } from '../components/tiles/conditional';
import { arrange } from './layout';
import { DEFAULT_COLUMNS, DEFAULT_GAP, DEFAULT_ROW_HEIGHT, minRows, pixelsOf, type FreeGridConfig, type GridItem } from './model';

/**
 * "Convert to free grid" for a columns section, without losing anything:
 *
 * - every tile keeps its columns: start and span become x and width (12 columns become 24 halves; a count that does
 *   not divide 24 keeps its own count), so widths and alignment stay exact;
 * - every tile keeps its vertical place: the rows (columnRow) or stacks are laid out as the columns view lays them
 *   out - row by row, each row as high as its highest tile, the same gaps - from the tiles' heights as the editor
 *   measured them (an authored flowHeight wins);
 * - the columns fields stay on the tiles and the section (only the layout type changes), so switching the layout
 *   back gives the old section; and the conversion is one step of the history (undo).
 *
 * Not offered where the free grid has no equivalent: tabs, the regions flow, custom column widths, detail panels.
 */

export type ConvertBlocker = 'tabs' | 'regions' | 'widths' | 'details';

export const convertBlocker = (container: Container): ConvertBlocker | null => {
  if ((container.layoutType || 'absolute-grid') !== 'columns') return null;
  if (parseSectionTabs(container.sectionTabs).length > 0) return 'tabs';
  if (container.columnFlow === 'regions') return 'regions';
  if (String(container.columnWidths || '').trim()) return 'widths';
  if ((container.components || []).some(c => c.properties?.disclosureGroup && c.properties?.collapsible)) return 'details';
  return null;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const int = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback);

/** Height of a tile the editor could not measure: what it authored, else a typical height of its kind. */
const fallbackHeight = (c: ContainerComponent): number => {
  if (typeof c.flowHeight === 'number' && c.flowHeight > 0) return c.flowHeight;
  if (c.type === 'chart') return (Number(c.properties?.chartHeight) || 260) + 40;
  if (c.type === 'bignumber' || c.type === 'stat') return 120;
  if (c.type === 'aggrid' || c.type === 'table') return 320;
  if (c.type === 'text' || c.type === 'heading' || c.type === 'divider') return 60;
  return 200;
};

interface Box {
  component: ContainerComponent;
  start: number;
  span: number;
  y: number;
  h: number;
}

/** Rows flow: a tile per cell (column, span, row, row span); a row is as high as its highest single-row tile. */
const layoutRows = (components: ContainerComponent[], columns: number, gap: number, heightOf: (c: ContainerComponent) => number): Box[] => {
  const cells = components.map((c, index) => {
    const start = clamp(int(c.column, index % columns), 0, columns - 1);
    return {
      component: c,
      start,
      span: clamp(int(c.columnSpan, 1), 1, columns - start),
      row: clamp(int(c.columnRow, index), 0, 100),
      rowSpan: clamp(int(c.columnRowSpan, 1), 1, 100)
    };
  });
  const lastRow = cells.reduce((max, c) => Math.max(max, c.row + c.rowSpan - 1), 0);
  const rowHeight = new Array(lastRow + 1).fill(0);
  cells
    .filter(c => c.rowSpan === 1)
    .forEach(c => {
      rowHeight[c.row] = Math.max(rowHeight[c.row], heightOf(c.component));
    });
  // a tile over several rows that is higher than them stretches its last row, as the CSS grid does
  cells
    .filter(c => c.rowSpan > 1)
    .sort((a, b) => a.row - b.row)
    .forEach(c => {
      const spanned = rowHeight.slice(c.row, c.row + c.rowSpan).reduce((sum, h) => sum + h, 0) + gap * (c.rowSpan - 1);
      const need = heightOf(c.component) - spanned;
      if (need > 0) rowHeight[c.row + c.rowSpan - 1] += need;
    });
  const top: number[] = [0];
  for (let r = 0; r <= lastRow; r++) top.push(top[r] + rowHeight[r] + gap);
  return cells.map(c => ({
    component: c.component,
    start: c.start,
    span: c.span,
    y: top[c.row],
    h: c.rowSpan === 1 ? heightOf(c.component) : top[c.row + c.rowSpan] - top[c.row] - gap
  }));
};

/**
 * Stacks flow: tiles with the same start and span stack in layout order; each stack is a grid item placed as the
 * CSS grid places it ("row dense": the first row whose columns are free), the rows as high as their highest stack.
 */
const layoutStacks = (components: ContainerComponent[], columns: number, gap: number, stackGap: number, heightOf: (c: ContainerComponent) => number): Box[] => {
  const stacks = new Map<string, { start: number; span: number; tiles: ContainerComponent[] }>();
  components.forEach((c, index) => {
    const start = clamp(int(c.column, index % columns), 0, columns - 1);
    const span = Math.min(Math.max(1, int(c.columnSpan, 1)), columns - start);
    const key = `${start}:${span}`;
    if (!stacks.has(key)) stacks.set(key, { start, span, tiles: [] });
    stacks.get(key)!.tiles.push(c);
  });
  const ordered = [...stacks.values()].sort((a, b) => a.start - b.start);
  const taken: boolean[][] = [];
  const free = (row: number, s: { start: number; span: number }) => {
    for (let col = s.start; col < s.start + s.span; col++) if (taken[row]?.[col]) return false;
    return true;
  };
  const placed = ordered.map(stack => {
    let row = 0;
    while (!free(row, stack)) row++;
    taken[row] = taken[row] || [];
    for (let col = stack.start; col < stack.start + stack.span; col++) taken[row][col] = true;
    const heights = stack.tiles.map(heightOf);
    return { ...stack, row, heights, height: heights.reduce((sum, h) => sum + h, 0) + stackGap * (heights.length - 1) };
  });
  const rows = placed.reduce((max, s) => Math.max(max, s.row), 0);
  const top: number[] = [0];
  for (let r = 0; r <= rows; r++) top.push(top[r] + Math.max(0, ...placed.filter(s => s.row === r).map(s => s.height)) + gap);
  return placed.flatMap(stack => {
    let y = top[stack.row];
    return stack.tiles.map((component, i) => {
      const box = { component, start: stack.start, span: stack.span, y, h: stack.heights[i] };
      y += stack.heights[i] + stackGap;
      return box;
    });
  });
};

/**
 * The section's changes for the free grid. `measured` gives a tile's height as drawn (px); tiles on the same cell
 * (alternatives by condition) share the highest of their heights.
 */
export const columnsToFreeGrid = (container: Container, measured: (component: ContainerComponent) => number | undefined): Partial<Container> => {
  const oldColumns = clamp(int(container.columnCount, 3), 1, 12);
  const columns = DEFAULT_COLUMNS % oldColumns === 0 ? DEFAULT_COLUMNS : oldColumns;
  const factor = columns / oldColumns;
  const gap = Math.max(0, int(container.columnGap, 12));
  const stackGap = container.stackGap !== undefined && Number.isFinite(Number(container.stackGap)) ? clamp(Number(container.stackGap), 0, 48) : gap;
  const grid: FreeGridConfig = { columns, rowHeight: DEFAULT_ROW_HEIGHT, gap };
  const components = container.components || [];
  const heightOf = (c: ContainerComponent) => {
    const authored = typeof c.flowHeight === 'number' && c.flowHeight > 0 ? c.flowHeight : undefined;
    const value = authored ?? measured(c);
    return value && value > 0 ? value : fallbackHeight(c);
  };
  const boxes =
    container.columnFlow === 'rows' ? layoutRows(components, oldColumns, gap, heightOf) : layoutStacks(components, oldColumns, gap, stackGap, heightOf);
  // the space below a tile up to the next one belongs to its cell (a cell includes the gap)
  const vertical = container.columnFlow === 'rows' ? gap : stackGap;
  const cellKey = (b: Box) => `${b.start}:${b.span}:${b.y}`;
  const tallest = new Map<string, number>();
  boxes.forEach(b => tallest.set(cellKey(b), Math.max(tallest.get(cellKey(b)) ?? 0, b.h)));
  const items: GridItem[] = boxes.map(b => {
    const top = Math.round(b.y / grid.rowHeight);
    const bottom = Math.round((b.y + (tallest.get(cellKey(b)) ?? b.h) + vertical) / grid.rowHeight);
    return { id: b.component.id, x: b.start * factor, w: b.span * factor, y: top, h: Math.max(minRows(grid), bottom - top) };
  });
  // rounding may make neighbours touch: resolve it per place (alternatives on one cell stay on it together)
  const places = groupBySamePlace(items, i => `${i.x}:${i.y}:${i.w}:${i.h}`);
  const settled = arrange(
    places.map(place => place[0]),
    { columns, fillUp: false, minRows: minRows(grid) }
  );
  const byId = new Map<string, GridItem>();
  places.forEach((place, k) => place.forEach(i => byId.set(i.id, { ...settled[k], id: i.id })));
  return {
    layoutType: 'absolute-grid',
    freeGrid: { ...(columns !== DEFAULT_COLUMNS ? { columns } : {}), ...(gap !== DEFAULT_GAP ? { gap } : {}) },
    ...(container.collapsible ? { sectionTitle: container.sectionTitle || container.disclosureTitle || 't:editor.details', sectionCollapsed: true } : {}),
    components: components.map(c => (byId.has(c.id) ? { ...c, ...pixelsOf(byId.get(c.id)!, grid) } : c))
  };
};
