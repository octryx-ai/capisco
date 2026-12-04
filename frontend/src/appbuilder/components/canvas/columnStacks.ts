import { Container, ContainerComponent } from '../../types';
import { regionSplit } from './layoutEditing';
import { groupBySamePlace } from '../tiles/conditional';

export const DEFAULT_COLUMNS = 3;
export const DEFAULT_GAP = 12;
export const DEFAULT_MIN_WIDTH = 320;
/** Twelve is the usual grid division: it maps thirds, quarters and sixths exactly. */
export const MAX_COLUMNS = 12;

export interface ColumnStack {
  start: number;
  spanWidth: number;
  tiles: ContainerComponent[];
  row?: number;
  rowSpan?: number;
  regional?: boolean;
  innerStart?: number;
  innerColumns?: number;
}

export interface ColumnStackLayout {
  container: Container;
  columns: number;
  targetColumns: number;
  editMode: boolean;
}

/** The configured column count, clamped to 1..MAX_COLUMNS. */
export const targetColumnCount = (container: Container): number => Math.min(MAX_COLUMNS, Math.max(1, container.columnCount ?? DEFAULT_COLUMNS));

/** Vertical distance between tiles of one column (default: the column gap). */
export const stackGapOf = (container: Container, gap: number): number =>
  Number.isFinite(Number(container.stackGap)) && container.stackGap !== undefined ? Math.min(48, Math.max(0, Number(container.stackGap))) : gap;

/**
 * When it gets too tight, everything stacks into ONE column. Fewer columns would scale start and span so that tiles overlap.
 */
export const responsiveColumnCount = (width: number | null, targetColumns: number, minWidth: number): number => {
  if (width === null) return targetColumns;
  return width / targetColumns >= minWidth ? targetColumns : 1;
};

/**
 * Bundle the tiles into stacks: everything with the same start column and width piles up as one grid item.
 * That is why differing heights do not affect the neighbours, and start/span shrink with the columns so nothing overflows.
 */
export function buildColumnStacks(
  { container, columns, targetColumns, editMode }: ColumnStackLayout,
  visibleComponents: ContainerComponent[],
  placedComponents: ContainerComponent[]
): ColumnStack[] {
  const groups = new Map<string, ColumnStack>();
  if (container.columnFlow === 'regions' && columns > 1) {
    const split = regionSplit(container, columns);
    const regions = [
      { start: 0, spanWidth: split, innerStart: 0, innerColumns: split, tiles: placedComponents.filter(c => (c.column ?? 0) < split), regional: true },
      {
        start: split,
        spanWidth: columns - split,
        innerStart: split,
        innerColumns: columns - split,
        tiles: placedComponents.filter(c => (c.column ?? 0) >= split),
        regional: true
      }
    ].filter(g => g.tiles.length);
    // A lone region spans the whole width. A primary region whose widgets reach past the split keeps the full grid so they do not overflow.
    return !editMode && regions.length === 1
      ? regions.map(region =>
          region.innerStart === 0 && region.tiles.some(c => (c.column ?? 0) + (c.columnSpan ?? split) > split)
            ? { ...region, start: 0, spanWidth: columns, innerColumns: columns }
            : { ...region, start: 0, spanWidth: columns }
        )
      : regions;
  }
  if (container.columnFlow === 'rows' && columns > 1) {
    const cells = visibleComponents.map((component, index) => ({
      start: Math.min(Math.max(0, component.column ?? index % targetColumns), columns - 1),
      spanWidth: Math.min(Math.max(1, component.columnSpan ?? 1), columns - Math.min(Math.max(0, component.column ?? index % targetColumns), columns - 1)),
      row: Math.min(100, Math.max(0, Math.floor(component.columnRow ?? index))),
      rowSpan: Math.min(100, Math.max(1, Math.floor(component.columnRowSpan ?? 1))),
      tiles: [component]
    }));
    // The editor draws every tile, also those a condition hides in the view. Tiles on the same cell go into one stack instead of on top of each other.
    return editMode
      ? groupBySamePlace(cells, cell => `${cell.start}:${cell.spanWidth}:${cell.row}:${cell.rowSpan}`).map(group => ({
          ...group[0],
          tiles: group.flatMap(cell => cell.tiles)
        }))
      : cells;
  }

  visibleComponents.forEach((component, index) => {
    const rawStart = Number.isFinite(component.column as number) ? (component.column as number) : index % targetColumns;
    const rawSpan = Math.max(1, component.columnSpan ?? 1);

    // Stacked (columns === 1) everything sits in one stack, otherwise what is configured on the tile applies.
    const start = columns === 1 ? 0 : Math.min(Math.max(0, rawStart), columns - 1);
    const spanWidth = columns === 1 ? 1 : Math.min(rawSpan, columns - start);

    const key = `${start}:${spanWidth}`;
    const present = groups.get(key);
    if (present) {
      present.tiles.push(component);
    } else {
      groups.set(key, { start, spanWidth, tiles: [component] });
    }
  });

  return [...groups.values()].sort((a, b) => a.start - b.start);
}
