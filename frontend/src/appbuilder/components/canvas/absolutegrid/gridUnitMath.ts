import { CANVAS_TOTAL_COLUMNS } from '../../../constants/grid';
import type { GridMetrics } from './absoluteGridTypes';

export const DEFAULT_WIDTH = 300;
export const DEFAULT_HEIGHT = 200;
export const MIN_WIDTH = 160;
export const MIN_HEIGHT = 120;
export const GRID_MARGIN: [number, number] = [0, 0];
export const GRID_PADDING: [number, number] = [0, 0];
export const WIDTH_EPSILON = 0.5;
/** Positions and widths are persisted relative to this width and scaled to the current width when rendering. */
export const REFERENCE_CANVAS_WIDTH = 1200;
/** Below this width the view stacks the tiles instead of placing them absolutely. */
export const STACKED_BREAKPOINT = 700;

/** Converts pixels to grid units (pixels / unit, rounded), never below minUnits. */
export const convertPxToUnits = (value: number, unit: number, minUnits = 1) => {
  if (!Number.isFinite(value) || value <= 0) {
    return minUnits;
  }
  const units = Math.round(value / unit);
  return Math.max(minUnits, units);
};

export const ensurePositive = (value: number) => (Number.isFinite(value) ? value : 0);

export const snapPositionTo = (value: number, snapSize: number) =>
  Math.max(0, Math.round(ensurePositive(value) / snapSize) * snapSize);

export const snapDimensionTo = (value: number, snapSize: number) =>
  Math.max(snapSize, Math.round(ensurePositive(value) / snapSize) * snapSize);

/** Grid metrics for the measured width: a fixed column count, rows as high as the snap size. */
export const computeGridMetrics = (containerWidth: number | null, storedWidth: number | null, snapSize: number): GridMetrics => {
  const effectiveWidth = containerWidth ?? storedWidth ?? 960;
  const width = Math.max(effectiveWidth, 480);
  const cols = CANVAS_TOTAL_COLUMNS;
  const colWidth = width / cols;
  const refColWidth = REFERENCE_CANVAS_WIDTH / cols;
  const rowHeight = snapSize;
  return {
    width,
    cols,
    colWidth,
    refColWidth,
    rowHeight,
    horizontalUnit: colWidth + GRID_MARGIN[0],
    verticalUnit: rowHeight + GRID_MARGIN[1]
  };
};
