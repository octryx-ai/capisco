export const CANVAS_TOTAL_COLUMNS = 43; // 43 columns: fine-grained placement on the free canvas
export const DEFAULT_CANVAS_WIDTH = 1292; // fallback width for the grid measurement (px), before anything was measured
/**
 * Default canvas width: 100 % of the available area.
 * Existing pages store their own width in the settings and are unaffected -
 * this value only applies to new pages, or pages that have none set.
 */
export const DEFAULT_CANVAS_MAX_WIDTH = 100;
export const DEFAULT_CANVAS_MAX_WIDTH_TYPE = '%'; // 'px' | '%' | 'vw'
/** Existing layouts stored only the number; without a unit, px applied. */
export const LEGACY_CANVAS_MAX_WIDTH_TYPE = 'px';
export const DEFAULT_GRID_GUTTER = 8;
export const MIN_CONTAINER_WIDTH = 240;
export const MAX_CONTAINER_WIDTH = 1920;

export const SNAP_TOLERANCE = 4;

export interface CanvasMaxWidth {
  /** Numeric value for the input field in the page settings */
  value: string;
  /** Unit for the selection in the page settings */
  unit: string;
  /** Ready-made CSS value for the canvas max-width */
  css: string;
}

/**
 * Resolves the canvas width from the page settings: no setting (or "0"/"none") means full width. A bare number is read
 * as px.
 */
export const resolveCanvasMaxWidth = (
  rawValue?: string | number | null,
  rawUnit?: string | null
): CanvasMaxWidth => {
  const value = rawValue === null || rawValue === undefined ? '' : String(rawValue).trim();

  if (!value || value === '0' || value.toLowerCase() === 'none') {
    return {
      value: String(DEFAULT_CANVAS_MAX_WIDTH),
      unit: DEFAULT_CANVAS_MAX_WIDTH_TYPE,
      css: `${DEFAULT_CANVAS_MAX_WIDTH}${DEFAULT_CANVAS_MAX_WIDTH_TYPE}`
    };
  }

  const unit = rawUnit || LEGACY_CANVAS_MAX_WIDTH_TYPE;
  return { value, unit, css: `${value}${unit}` };
};

// Responsive breakpoints
export const BREAKPOINTS = {
  mobile: 450,
  tablet: 768,
  desktop: 1024,
  wide: 1440,
} as const;

export type BreakpointType = keyof typeof BREAKPOINTS;

export const GRID_MEASUREMENTS = {
  minColumns: 1,
  maxColumns: CANVAS_TOTAL_COLUMNS,
};

export const CANVAS_FALLBACK_WIDTHS: Record<string, number> = {
  canvas: DEFAULT_CANVAS_WIDTH,
};

// Grid Configuration per Breakpoint
export const BREAKPOINT_COLUMNS: Record<BreakpointType, number> = {
  mobile: 12,
  tablet: 24,
  desktop: 43,
  wide: 43,
};

// Inner padding per sub-container type (px)
export const SUBCONTAINER_PADDING: Record<string, number> = {
  container: 20,
  form: 20,
  modal: 10,
  listview: 19,
  default: 16,
};
