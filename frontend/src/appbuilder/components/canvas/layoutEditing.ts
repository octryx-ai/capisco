import type {Container, ContainerComponent} from '../../types';

export const LAYOUT_DRAG_TYPE = 'application/x-appbuilder-layout-item';
export interface ResizeOption { value: number; pixel: number }

export function beginLayoutDrag(data: DataTransfer, containerId: string, componentId: string) {
  data.setData(LAYOUT_DRAG_TYPE, JSON.stringify({containerId, componentId}));
  data.setData('componentId', componentId);
  data.effectAllowed = 'move';
}

/** Keep native inputs, links, resize handles and non-drag buttons out of tile drag initiation. */
export function isInteractiveDragTarget(target: EventTarget | null): boolean {
  const el = target instanceof Element ? target : (target as Node | null)?.parentElement ?? null;
  return !!el?.closest('input, textarea, select, [contenteditable="true"], [role="slider"], a, button:not(.apb-tile-strip__drag)');
}

export function draggedLayoutItem(data: DataTransfer, containerId: string): string | null {
  try {
    const item = JSON.parse(data.getData(LAYOUT_DRAG_TYPE));
    return item.containerId === containerId && typeof item.componentId === 'string' ? item.componentId : null;
  } catch { return null; }
}

export function reorderLayoutItem(items: ContainerComponent[], id: string, before: string | null) {
  const item = items.find(candidate => candidate.id === id);
  if (!item || id === before || before !== null && !items.some(candidate => candidate.id === before)) return items;
  const rest = items.filter(candidate => candidate.id !== id);
  const index = before === null ? rest.length : rest.findIndex(candidate => candidate.id === before);
  const next = [...rest.slice(0, index), item, ...rest.slice(index)];
  return next.every((candidate, i) => candidate === items[i]) ? items : next;
}

export function moveLayoutItem(items: ContainerComponent[], id: string, delta: -1 | 1) {
  const index = items.findIndex(item => item.id === id);
  if (index < 0 || index + delta < 0 || index + delta >= items.length) return items;
  return reorderLayoutItem(items, id, delta < 0 ? items[index - 1].id : items[index + 2]?.id ?? null);
}

export function moveColumnItem(container: Container, id: string, column: number, span: number, before: string | null, swapTargetId?: string | null) {
  const moved = container.components.find(item => item.id === id);
  if (!moved || id === before) return container.components;
  // In explicit row-grid layouts ('rows'), dropping a tile onto a tile in a different cell swaps their
  // grid coordinates cleanly instead of piling both onto the same row/column and leaving an empty hole.
  if (container.columnFlow === 'rows' && swapTargetId && swapTargetId !== id) {
    const target = container.components.find(item => item.id === swapTargetId);
    if (target && target.properties?.sectionTab === moved.properties?.sectionTab) {
      const sameCell = (moved.column ?? 0) === (target.column ?? 0)
        && (moved.columnSpan ?? 1) === (target.columnSpan ?? 1)
        && moved.columnRow === target.columnRow;
      if (!sameCell) {
        const movedSlot = { column: moved.column, columnSpan: moved.columnSpan, columnRow: moved.columnRow, columnRowSpan: moved.columnRowSpan };
        const targetSlot = { column: target.column, columnSpan: target.columnSpan, columnRow: target.columnRow, columnRowSpan: target.columnRowSpan };
        return container.components.map(item =>
          item.id === id ? { ...item, ...targetSlot }
            : item.id === swapTargetId ? { ...item, ...movedSlot }
              : item
        );
      }
    }
  }
  const reordered = reorderLayoutItem(container.components, id, before);
  if (reordered === container.components && moved.column === column && moved.columnSpan === span) return container.components;
  const next = reordered.map(item => item.id === id ? {...item,column,columnSpan:span} : item);
  // In aligned/region layouts, authored rows override array order. Update the
  // affected stack as one layout operation instead of showing an inert drag.
  if (container.columnFlow === 'regions' || container.columnFlow === 'rows') {
    const peers = next.filter(item => (item.column ?? 0) === column && (item.columnSpan ?? 1) === span
      && item.properties?.sectionTab === moved.properties?.sectionTab);
    if (peers.some(item => item.columnRow !== undefined)) {
      let row = Math.min(...peers.map(item => Math.max(0,item.columnRow ?? 0)));
      const rows = new Map(peers.map(item => {const current=row;row+=Math.max(1,item.columnRowSpan??1);return [item.id,current];}));
      return next.map(item => rows.has(item.id) ? {...item,columnRow:rows.get(item.id)} : item);
    }
  }
  return next;
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
export const columnCount = (count: number | undefined) => clamp(Math.floor(Number.isFinite(count) ? count! : 3), 1, 12);
export const regionSplit = (container: Container, count = columnCount(container.columnCount)) =>
  clamp(Math.floor(Number.isFinite(container.contextColumn) ? container.contextColumn! : Math.round(count * 2 / 3)), 1, Math.max(1, count - 1));

export function columnBounds(container: Container, component: ContainerComponent) {
  const count = columnCount(container.columnCount);
  const start = clamp(Math.floor(Number.isFinite(component.column) ? component.column! : 0), 0, count - 1);
  const split = regionSplit(container, count);
  const regional = container.columnFlow === 'regions' && count > 1;
  const regionStart = regional && start >= split ? split : 0;
  const regionEnd = regional && start < split ? split : count;
  return {count, start, regionStart, regionEnd, maxSpan: regionEnd - start};
}

/** Keep each existing tile on its original side; full-region tiles continue filling it. */
export function resizeRegions(container: Container, nextSplit: number): Partial<Container> | null {
  if (!Number.isFinite(nextSplit)) return null;
  const count = columnCount(container.columnCount);
  if (count < 2 || container.columnFlow !== 'regions') return null;
  const previous = regionSplit(container, count);
  const split = clamp(Math.round(nextSplit), 1, count - 1);
  if (split === previous) return null;
  const components = container.components.map(component => {
    const column = clamp(Math.floor(component.column ?? 0), 0, count - 1);
    const right = column >= previous;
    const oldStart = right ? previous : 0, oldSize = right ? count - previous : previous;
    const start = right ? split : 0, size = right ? count - split : split;
    const offset = clamp(column - oldStart, 0, size - 1);
    const span = Math.max(1, Math.floor(component.columnSpan ?? oldSize));
    const fills = column === oldStart && span >= oldSize;
    return {...component, column: start + offset, columnSpan: fills ? size : Math.min(span, size - offset)};
  });
  return {contextColumn: split, components};
}

/** Measured CSS grid tracks also support configured unequal column widths. */
export function spanOptions(grid: HTMLElement, start: number, end: number, count: number, fallbackGap: number): ResizeOption[] {
  const style = getComputedStyle(grid);
  const pixels = style.gridTemplateColumns.trim().split(/\s+/).map(value => /^\d+(?:\.\d+)?px$/.test(value) ? parseFloat(value) : NaN);
  const parsedGap = Number.parseFloat(style.columnGap);
  const gap = Number.isFinite(parsedGap) ? parsedGap : fallbackGap;
  const width = grid.getBoundingClientRect().width;
  const tracks = pixels.length === count && pixels.every(Number.isFinite)
    ? pixels : Array(count).fill(Math.max(1, (width - gap * (count - 1)) / count));
  const options: ResizeOption[] = [];
  let pixel = 0;
  for (let column = start; column < end; column++) {
    pixel += tracks[column] + (column > start ? gap : 0);
    options.push({value: column - start + 1, pixel});
  }
  return options;
}

export function permittedSpans(options: ResizeOption[], component: ContainerComponent) {
  return options.filter(option => (!component.minWidth || option.pixel >= component.minWidth)
    && (!component.maxWidth || option.pixel <= component.maxWidth));
}

export function existingHeightBounds(component: ContainerComponent) {
  const height = Number(component.gridHeight);
  if (!Number.isFinite(height) || height <= 0) return null;
  const min = component.minHeight ?? Math.min(48, height);
  const max = component.maxHeight ?? Math.max(800, height);
  return max >= min ? {min, max} : null;
}
