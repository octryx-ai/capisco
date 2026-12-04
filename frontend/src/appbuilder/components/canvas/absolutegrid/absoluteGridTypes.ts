export type PixelRect = { gridX: number; gridY: number; gridWidth: number; gridHeight: number };

export type DockingHighlight = {
  key: string;
  rect: PixelRect;
  label?: string;
};

export type GridMetrics = {
  width: number;
  cols: number;
  refColWidth: number;
  colWidth: number;
  rowHeight: number;
  horizontalUnit: number;
  verticalUnit: number;
};

/** Column mode: start and width (in grid units) of each of the N equal columns. */
export type ColumnGeometry = {
  starts: number[];
  widths: number[];
  columnOf: (xUnits: number) => number;
};

export type CompactType = 'vertical' | 'horizontal' | null;
