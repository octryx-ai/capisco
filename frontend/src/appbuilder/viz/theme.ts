/**
 * Shared colour and mark system for all charts, with a validated palette: in light mode aqua, yellow and magenta fall
 * below 3:1 and need direct labels or the table view, in dark mode direct labels are mandatory from four series on.
 * Fixed rules: categorical colours in a fixed order following the entity, single-hue sequential and two-pole diverging
 * ramps, reserved status colours and no second y axis.
 */

import { textOnBackground, TEXT_DARK } from '../utils/contrast';

export type VizMode = 'light' | 'dark';

export interface VizTheme {
  mode: VizMode;
  /** Categorical slots in a fixed order (max. 8). */
  categorical: string[];
  /** Sequential single-hue ramp light -> dark (for heatmap, choropleth). */
  sequential: string[];
  /** Ordinal steps (discrete ordered marks such as funnel) - the lightest step holds 2:1. */
  ordinal: string[];
  /** Diverging: warm/cold with a neutral middle. */
  diverging: { negative: string[]; neutral: string; positive: string[] };
  status: { good: string; warning: string; serious: string; critical: string };
  surface: string;
  plane: string;
  ink: { primary: string; secondary: string; muted: string };
  grid: string;
  axis: string;
  /** Series that step back as "context" (the emphasis form). */
  deemphasis: string;
  /** Tones that fall below 3:1 on this surface - labels are mandatory there. */
  lowContrast: string[];
}

const LIGHT: VizTheme = {
  mode: 'light',
  categorical: ['#2a78d6', '#1baf7a', '#eda100', '#008300', '#4a3aa7', '#e34948', '#e87ba4', '#eb6834'],
  sequential: ['#cde2fb', '#b7d3f6', '#9ec5f4', '#86b6ef', '#6da7ec', '#5598e7', '#3987e5', '#2a78d6', '#256abf', '#1c5cab', '#184f95', '#104281', '#0d366b'],
  ordinal: ['#86b6ef', '#6da7ec', '#3987e5', '#2a78d6', '#256abf', '#1c5cab', '#184f95'],
  diverging: {
    negative: ['#d03b3b', '#e34948', '#e87b7b', '#f3b9b9'],
    neutral: '#f0efec',
    positive: ['#b7d3f6', '#86b6ef', '#3987e5', '#1c5cab']
  },
  /*
   * The four states come from the house palette, so they mean the same in a chart as anywhere else. The house tones
   * also reach at least 4.68:1 on white.
   */
  status: { good: '#1c7a52', warning: '#a2670f', serious: '#84540c', critical: '#c02f2f' },
  /*
   * The chart chrome uses the application's cool neutral scale, so a chart does not read as a patch from another
   * product. The axis tone #bec2ca holds 1.79:1 on white.
   */
  surface: '#ffffff',
  plane: '#f9fafb',
  ink: { primary: '#16181d', secondary: '#4a5058', muted: '#656c7a' },
  grid: '#e8e9ec',
  axis: '#bec2ca',
  deemphasis: '#bec2ca',
  lowContrast: ['#1baf7a', '#eda100', '#e87ba4']
};

const DARK: VizTheme = {
  mode: 'dark',
  categorical: ['#3987e5', '#199e70', '#c98500', '#008300', '#9085e9', '#e66767', '#d55181', '#d95926'],
  sequential: ['#0d366b', '#104281', '#184f95', '#1c5cab', '#256abf', '#2a78d6', '#3987e5', '#5598e7', '#6da7ec', '#86b6ef', '#9ec5f4', '#b7d3f6', '#cde2fb'],
  ordinal: ['#184f95', '#1c5cab', '#256abf', '#2a78d6', '#3987e5', '#5598e7', '#86b6ef'],
  diverging: {
    negative: ['#d03b3b', '#e66767', '#e88f8f', '#4a2b2b'],
    neutral: '#383835',
    positive: ['#184f95', '#256abf', '#3987e5', '#86b6ef']
  },
  status: { good: '#22a06b', warning: '#d9a441', serious: '#c99a3a', critical: '#e08585' },
  // Surfaces from the same palette as the rest of the application
  // (utils/surface, taken from the AG Grid theme) - a chart should not sit in
  // the tile as a differently coloured patch.
  // Must equal --dark-surface / --dark-page (index.css, utils/surface.ts):
  // the old AG Grid grey #2b2b2b made every chart a lighter patch on the page.
  surface: '#161b22',
  plane: '#0e1116',
  // "muted" was #898781: a contrast of 4.1 on the surface, and so below the
  // standard. Axis and hint texts are not decoration, they explain the chart.
  ink: { primary: '#ffffff', secondary: '#d4d3cc', muted: '#a8a69f' },
  grid: '#2b313a',
  axis: '#3d4550',
  deemphasis: '#4a5058',
  lowContrast: ['#008300']
};

/** Mark defaults that are the same in every chart. */
export const MARKS = {
  /** Bars never fill the whole band width. */
  barMaxThickness: 24,
  barRadius: 4,
  lineWidth: 2,
  /** Dots at least 8px across, so they can be hit. */
  dotRadius: 4,
  activeDotRadius: 6,
  /** Areas are a wash, not a solid block. */
  areaOpacity: 0.1,
  /** A white separation between touching marks - not a border. */
  surfaceGap: 2,
  gridWidth: 1,
  /** Minimum size of a hit area. */
  hitTarget: 24,
  fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  axisFontSize: 11,
  labelFontSize: 11,
  /**
   * Strip for an axis title, in addition to the tick-label band, so title and numbers never overlap. It is only
   * reserved when a title is present.
   */
  axisTitleSpace: 18,
  /**
   * The axis title stands out from the tick labels through font weight, not
   * through a second colour - a colour would be another signal without a
   * meaning of its own.
   */
  axisTitleFontSize: 11,
  axisTitleWeight: 600,
  /**
   * Minimum gap between two axis labels: recharts' 5px avoids overlap but turns many labels into a band of digits.
   * 16px, roughly one character, keeps them recognisable as separate values.
   */
  axisMinTickGap: 16,
  /**
   * Minimum vertical gap between two direct labels at the line end. At 11px type a line is 13px high, so 16px leaves
   * 3px of air between neighbouring names.
   */
  labelMinGap: 16,
  /**
   * From here on a direct label counts as moved and gets a leader line. Below
   * that it still sits visibly at the line end.
   */
  labelLeaderThreshold: 2
} as const;

/** The four margins of the plot area, in px. */
export interface PlotMargin {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Measurements for the margin between the tile edge and the axis bands plus plot area. The right margin is computed
 * from the widest direct label instead of a fixed number that only fitted charts with a second axis.
 */
export const PLOT_MARGIN = {
  /** Margin with no special content: every chart without direct labels is drawn with it. */
  base: { top: 8, right: 12, bottom: 4, left: 4 } as PlotMargin,
  /** Pie charts have no axes and the same margin all round. */
  circleBase: { top: 8, right: 8, bottom: 8, left: 8 } as PlotMargin,
  /**
   * Gap between the dot at the line end and the start of the direct label.
   * The drawing uses THE SAME measure - otherwise the margin would be computed
   * with a different gap than the one actually drawn.
   */
  labelGap: MARKS.dotRadius + 4,
  /** Slack behind the longest direct label, carried over from the old fixed margin so existing pages look the same. */
  labelSlack: 6,
  /**
   * Upper bound of the automatic margin, so a runaway series label cannot eat the plot area (real names measure up to
   * 128px). A wider margin can be set explicitly.
   */
  autoMax: 160
} as const;

/**
 * What the automatic needs to know about the content. All optional: what is not
 * stated needs no room either.
 */
export interface PlotMarginInput {
  /** Widest direct label in px. 0/absent = none are drawn. */
  labelWidth?: number;
  /**
   * Width of the right axis band. Direct labels may sit over it - that strip is
   * real room and is counted.
   */
  rightBand?: number;
  /** Axis title below present? */
  titleBelow?: boolean;
  /** Axis title on the left present? */
  titleLeft?: boolean;
  /**
   * The strip the x band already holds for the title itself (XAxis.height).
   * What the band carries, the margin does not book twice.
   */
  titleBandBelow?: number;
  /** The same for the Y band (YAxis.width). */
  titleBandLeft?: number;
  /** Base values the automatic builds on (a pie computes differently). */
  base?: PlotMargin;
  /**
   * The business user's explicit setting per page, raw from the properties
   * dialog. Empty or unparseable means automatic.
   */
  override?: Partial<Record<keyof PlotMargin, string | number | undefined>>;
}

/** A margin value from the dialog. Empty, negative or unreadable = no value. */
const overrideValue = (raw: string | number | undefined): number | undefined => {
  if (raw === undefined || raw === null) return undefined;
  // Clean first, then check: Number('   ') is 0, so a field with spaces would
  // otherwise be a setting of zero pixels instead of "nothing entered".
  const text = String(raw).trim();
  if (text === '') return undefined;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n);
};

/**
 * Plot area margin: automatic, overridden by an explicit setting. Right: room for the widest direct label minus the
 * right axis band; bottom/left: the title strip where the axis band does not hold it.
 */
export const plotMargin = (e: PlotMarginInput = {}): PlotMargin => {
  const base = e.base ?? PLOT_MARGIN.base;
  const width = e.labelWidth ?? 0;
  const rightNeeded = width > 0
    ? PLOT_MARGIN.labelGap + Math.ceil(width) + PLOT_MARGIN.labelSlack - (e.rightBand ?? 0)
    : 0;
  const titleStrip = (present: boolean | undefined, band: number | undefined) =>
    (present ? Math.max(0, MARKS.axisTitleSpace - (band ?? 0)) : 0);
  const auto: PlotMargin = {
    top: base.top,
    right: Math.min(PLOT_MARGIN.autoMax, Math.max(base.right, rightNeeded)),
    bottom: base.bottom + titleStrip(e.titleBelow, e.titleBandBelow),
    left: base.left + titleStrip(e.titleLeft, e.titleBandLeft)
  };
  const v = e.override ?? {};
  return {
    top: overrideValue(v.top) ?? auto.top,
    right: overrideValue(v.right) ?? auto.right,
    bottom: overrideValue(v.bottom) ?? auto.bottom,
    left: overrideValue(v.left) ?? auto.left
  };
};

/** Measuring context, fetched once; undefined = not attempted yet. */
let measureContext: CanvasRenderingContext2D | null | undefined;

/**
 * Width of a text in the chart font in px, measured on a canvas with the same font the SVG draws. Without a canvas
 * (tests, server) an average-width estimate errs on the large side.
 */
export const textWidth = (text: string, fontSize: number = MARKS.labelFontSize): number => {
  if (!text) return 0;
  if (measureContext === undefined) {
    measureContext = typeof document !== 'undefined'
      ? document.createElement('canvas').getContext('2d')
      : null;
  }
  if (measureContext) {
    measureContext.font = `${fontSize}px ${MARKS.fontFamily}`;
    const measuredWidth = measureContext.measureText(text).width;
    if (measuredWidth > 0) return measuredWidth;
  }
  return text.length * fontSize * 0.55;
};

export const getVizTheme = (mode: VizMode): VizTheme => (mode === 'dark' ? DARK : LIGHT);

/** The application's current mode: Tailwind switches darkness via the "dark" class. */
export const detectVizMode = (): VizMode =>
  typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light';

/**
 * Colour of a series by its FIXED slot. The caller passes the index from the
 * immutable series list, not the running number of the currently visible
 * series - otherwise the colour changes when filtering.
 */
export const seriesColor = (theme: VizTheme, index: number): string =>
  theme.categorical[index % theme.categorical.length];

/**
 * Beyond 8 series colouring stops. The caller should bundle the rest as
 * "other" or split into small multiples; this function says whether that is
 * necessary.
 */
export const exceedsSeriesCeiling = (count: number): boolean => count > 8;

/** Step of a sequential ramp for a value in [0,1]. */
export const sequentialStep = (theme: VizTheme, t: number): string => {
  const ramp = theme.sequential;
  if (!Number.isFinite(t)) return ramp[0];
  const clamped = Math.max(0, Math.min(1, t));
  return ramp[Math.round(clamped * (ramp.length - 1))];
};

/** Step of a diverging scale for a value in [-1,1]. */
export const divergingStep = (theme: VizTheme, t: number): string => {
  if (!Number.isFinite(t) || Math.abs(t) < 0.02) return theme.diverging.neutral;
  const arm = t < 0 ? theme.diverging.negative : theme.diverging.positive;
  const idx = Math.min(arm.length - 1, Math.floor(Math.abs(t) * arm.length));
  return t < 0 ? arm[arm.length - 1 - idx] : arm[idx];
};

/**
 * Text colour for a label inside a filled mark, computed by utils/contrast like tables and surfaces. Outside a mark
 * text never carries the series colour but an ink token.
 */
export const inkOnFill = (fill: string): string => textOnBackground(fill) ?? TEXT_DARK;

/** Does this colour need relief (label/table) on the current surface? */
export const needsRelief = (theme: VizTheme, color: string): boolean =>
  theme.lowContrast.includes(color.toLowerCase());
