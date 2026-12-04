import type { Layout as RGLLayout } from 'react-grid-layout';
import type { ContainerComponent } from '../../../types';
import type { ColumnGeometry, GridMetrics, PixelRect } from './absoluteGridTypes';
import { committedColumnOf } from './columnLayout';

/**
 * The geometry to persist for a committed layout item: x (and auto width) in reference pixels, y and height from the visual rect.
 * In column mode x and width snap to the committed column.
 */
export const storedGeometryFor = (
  item: RGLLayout,
  rect: PixelRect,
  components: ContainerComponent[],
  metrics: Pick<GridMetrics, 'colWidth' | 'refColWidth'>,
  columnGeometry: ColumnGeometry | null,
  movedId?: string
): Partial<ContainerComponent> => {
  if (columnGeometry) {
    const col = committedColumnOf(item, components, columnGeometry, metrics.refColWidth, movedId);
    return {
      gridX: Math.round(columnGeometry.starts[col] * metrics.refColWidth),
      gridY: rect.gridY,
      gridWidth: Math.round(columnGeometry.widths[col] * metrics.refColWidth),
      gridHeight: rect.gridHeight
    };
  }
  // A fixed width (autoWidth off) is stored in screen pixels, mirroring the conversion done when rendering.
  const component = components.find(c => c.id === String(item.i));
  const fixedWidth = component?.properties?.autoWidth === false;
  return {
    gridX: Math.round(item.x * metrics.refColWidth),
    gridY: rect.gridY,
    gridWidth: Math.round(item.w * (fixedWidth ? metrics.colWidth : metrics.refColWidth)),
    gridHeight: rect.gridHeight
  };
};
