import { Container, ContainerComponent } from '../../types';
import type { FlowSizeChange } from './CornerResizeHandle';
import { resizeRegions } from './layoutEditing';

export interface ColumnTileResize {
  container: Container;
  component: ContainerComponent;
  change: FlowSizeChange;
  /** The tile sits in a region (columnFlow "regions"). */
  regional: boolean;
  start: number;
  spanWidth: number;
  columns: number;
  selectedComponentIds: string[];
  onUpdateContainer?: (containerId: string, updates: Partial<Container>) => void;
  onUpdateComponent?: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
}

/**
 * Apply a corner-handle resize of a column tile. Regions move the split, a multi-selection resizes together, and in "rows" a widened tile shrinks its
 * right neighbour.
 */
export function resizeColumnTile({
  container,
  component,
  change,
  regional,
  start,
  spanWidth,
  columns,
  selectedComponentIds,
  onUpdateContainer,
  onUpdateComponent
}: ColumnTileResize): void {
  const heightPatch = change.height === undefined ? {} : { flowHeight: change.height, gridHeight: undefined };
  if (regional && onUpdateContainer) {
    const patch = change.width === undefined ? null : resizeRegions(container, change.width);
    const batchIds = selectedComponentIds.length > 1 && selectedComponentIds.includes(component.id) ? new Set(selectedComponentIds) : new Set([component.id]);
    const components = (patch?.components ?? container.components).map(item => (batchIds.has(item.id) ? { ...item, ...heightPatch } : item));
    onUpdateContainer(container.id, { ...patch, components });
  } else if (selectedComponentIds.length > 1 && selectedComponentIds.includes(component.id) && onUpdateContainer) {
    const batchIds = new Set(selectedComponentIds);
    const components = container.components.map(item => {
      if (!batchIds.has(item.id)) return item;
      const itemStart = Math.min(Math.max(0, item.column ?? 0), columns - 1);
      const widthPatch = change.width === undefined ? {} : { columnSpan: Math.max(1, Math.min(change.width, columns - itemStart)) };
      return { ...item, ...heightPatch, ...widthPatch };
    });
    onUpdateContainer(container.id, { components });
  } else if (container.columnFlow === 'rows' && change.width !== undefined && onUpdateContainer) {
    const oldEnd = start + spanWidth;
    const newEnd = start + change.width;
    const neighbor = container.components.find(
      item =>
        item.id !== component.id &&
        item.properties?.sectionTab === component.properties?.sectionTab &&
        item.columnRow === component.columnRow &&
        (item.column ?? 0) === oldEnd
    );
    const neighborEnd = neighbor ? (neighbor.column ?? 0) + Math.max(1, neighbor.columnSpan ?? 1) : -1;
    if (neighbor && newEnd > start && newEnd < neighborEnd) {
      const components = container.components.map(item =>
        item.id === component.id
          ? { ...item, ...heightPatch, columnSpan: change.width }
          : item.id === neighbor.id
            ? { ...item, column: newEnd, columnSpan: neighborEnd - newEnd }
            : item
      );
      onUpdateContainer(container.id, { components });
    } else if (onUpdateComponent) {
      onUpdateComponent(component.id, container.id, { ...heightPatch, columnSpan: change.width });
    }
  } else if (onUpdateComponent) {
    onUpdateComponent(component.id, container.id, { ...heightPatch, ...(change.width === undefined ? {} : { columnSpan: change.width }) });
  }
}
