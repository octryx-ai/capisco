import { Layout as RGLLayout, Utils as RGLUtils } from 'react-grid-layout';
import type { ContainerComponent } from '../../../types';
import type { ColumnGeometry, CompactType, GridMetrics } from './absoluteGridTypes';
import { applyColumnMode } from './columnLayout';
import { DEFAULT_HEIGHT, DEFAULT_WIDTH, MIN_HEIGHT, MIN_WIDTH, convertPxToUnits } from './gridUnitMath';

const gridLayoutFunctions = RGLUtils ?? ({} as any);
export const { compact, correctBounds } = gridLayoutFunctions;

type BuildLayoutParams = {
  components: ContainerComponent[];
  metrics: GridMetrics;
  snapDimension: (value: number) => number;
  editMode: boolean;
  compactType: CompactType;
  columnGeometry: ColumnGeometry | null;
  columnsStacked: boolean;
};

/** Turns the stored component geometry (reference pixels) into react-grid-layout items in grid units. */
export const buildAbsoluteGridLayout = ({
  components,
  metrics,
  snapDimension,
  editMode,
  compactType,
  columnGeometry,
  columnsStacked
}: BuildLayoutParams): RGLLayout[] => {
  const items: RGLLayout[] = [];
  let cursorX = 0;
  let cursorY = 0;
  let rowHeightUnits = 0;

  components.forEach((component) => {
    const widthPx = snapDimension(component.gridWidth ?? DEFAULT_WIDTH);
    const heightPx = snapDimension(component.gridHeight ?? DEFAULT_HEIGHT);

    // Auto width (default) scales with the container (reference 1200px). Switched off, the pixel width stays fixed.
    const autoWidth = component.properties?.autoWidth !== false;
    const widthUnitBasis = autoWidth ? metrics.refColWidth : metrics.colWidth;

    const widthUnits = Math.min(convertPxToUnits(widthPx, widthUnitBasis, 1), metrics.cols);
    const heightUnits = convertPxToUnits(heightPx, metrics.rowHeight, 1);

    const hasStoredPosition = Number.isFinite(component.gridX) && Number.isFinite(component.gridY);

    let xUnits: number;
    let yUnits: number;

    if (hasStoredPosition) {
      // Stored values are pixels; convert them to grid units.
      const storedX = Math.round((component.gridX ?? 0) / metrics.refColWidth);
      const storedY = Math.round((component.gridY ?? 0) / metrics.rowHeight);

      xUnits = Math.max(0, Math.min(storedX, Math.max(0, metrics.cols - widthUnits)));
      yUnits = Math.max(0, storedY);
    } else {
      if (cursorX + widthUnits > metrics.cols) {
        cursorX = 0;
        cursorY += Math.max(rowHeightUnits, 1);
        rowHeightUnits = 0;
      }

      xUnits = cursorX;
      yUnits = cursorY;
      cursorX += widthUnits;
      rowHeightUnits = Math.max(rowHeightUnits, heightUnits);
    }

    const minWidthPx = component.minWidth ? snapDimension(component.minWidth) : snapDimension(MIN_WIDTH);
    const minHeightPx = component.minHeight ? snapDimension(component.minHeight) : snapDimension(MIN_HEIGHT);
    const minWUnits = convertPxToUnits(minWidthPx, widthUnitBasis, 1);
    const minHUnits = convertPxToUnits(minHeightPx, metrics.rowHeight, 1);

    const maxWidthPx = component.maxWidth ? snapDimension(component.maxWidth) : undefined;
    const maxHeightPx = component.maxHeight ? snapDimension(component.maxHeight) : undefined;
    const maxWUnits = maxWidthPx !== undefined
      ? convertPxToUnits(maxWidthPx, widthUnitBasis, minWUnits)
      : undefined;
    const maxHUnits = maxHeightPx !== undefined
      ? convertPxToUnits(maxHeightPx, metrics.rowHeight, minHUnits)
      : undefined;

    items.push({
      i: component.id,
      x: xUnits,
      y: yUnits,
      w: Math.max(1, Math.min(widthUnits, metrics.cols)),
      h: Math.max(1, heightUnits),
      minW: Math.max(1, Math.min(minWUnits, metrics.cols)),
      minH: Math.max(1, minHUnits),
      maxW: maxWUnits ? Math.max(minWUnits, Math.min(maxWUnits, metrics.cols)) : undefined,
      maxH: maxHUnits,
      static: !editMode
    });
  });

  if (columnGeometry) {
    applyColumnMode(items, columnGeometry, columnsStacked, metrics.cols);
  }

  if (typeof compact === 'function' && compactType && items.length > 0) {
    return compact(items, compactType, metrics.cols);
  }

  return items;
};
