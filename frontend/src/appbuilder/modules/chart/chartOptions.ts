/**
 * The rendering options of the chart widget, read from its stored properties. One rule carries this file:
 * every option has a default that reproduces the chart exactly as it was drawn before the option existed.
 */
import { effectivePointClick } from '../../crossfilter/state';

export type Orientation = 'vertical' | 'horizontal';
export type StackMode = 'none' | 'normal' | 'expand' | 'stream';
export type YScale = 'linear' | 'log';
export type XSort = '' | 'asc' | 'desc' | 'valueAsc' | 'valueDesc';
export type ValueLabels = 'none' | 'all' | 'last';
export type Zoom = 'none' | 'brush' | 'drag';
export type TooltipSort = 'none' | 'asc' | 'desc';
export type Tone = 'critical' | 'warning' | 'good' | 'neutral';
/** 'crossfilter': the clicked value filters the page (crossfilter/model.ts); the default when the page has cross-filtering on. */
export type PointClick = '' | 'drill' | 'select' | 'param' | 'crossfilter';
export type Mark = 'bar' | 'line' | 'area' | 'step';

export interface BandDef {
  /** column with the lower edge */
  low: string;
  /** column with the upper edge */
  high: string;
  label?: string;
  /** series key whose colour (and axis) the band takes */
  series?: string;
  color?: string;
}

export interface ReferenceLineDef {
  /** y / y2: horizontal line at a value or along a column; x: vertical line at an x value */
  axis: 'y' | 'y2' | 'x';
  value?: number | string;
  /** y / y2: a column - the threshold follows it per x (drawn as a dashed step line) */
  field?: string;
  label?: string;
  tone: Tone;
}

export interface ReferenceAreaDef {
  axis: 'x' | 'y' | 'y2';
  from?: number | string;
  to?: number | string;
  label?: string;
  tone: Tone;
}

export interface SeriesStyle {
  mark?: Mark;
  dash?: boolean;
}

export interface EventSource {
  /** named page query with the events (second query) */
  query: string;
  timeField: string;
  labelField: string;
  endField: string;
  toneField: string;
}

export interface ChartOptions {
  orientation: Orientation;
  stackMode: StackMode;
  donut: boolean;
  yScale: YScale;
  yMin?: number;
  yMax?: number;
  y2Min?: number;
  y2Max?: number;
  xSort: XSort;
  xLabelAngle: number;
  valueLabels: ValueLabels;
  zoom: Zoom;
  tooltipSort: TooltipSort;
  tooltipTotal: boolean;
  yFormat: string;
  y2Format: string;
  xFormat: string;
  seriesFormats: Record<string, string>;
  seriesStyles: Record<string, SeriesStyle>;
  stableColors: boolean;
  bands: BandDef[];
  /** bands = "auto": <series>__band_lo / <series>__band_hi of the chart query */
  bandsAuto: boolean;
  referenceLines: ReferenceLineDef[];
  referenceAreas: ReferenceAreaDef[];
  events: EventSource | null;
  /** column of the chart's own rows; a non-empty value marks that x as an event */
  eventColumn: string;
  exportMenu: boolean;
  pointClick: PointClick;
  pointParam: string;
}

const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v).trim());
const isTrue = (v: unknown): boolean => v === true || v === 'true';

const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => {
  const s = str(v) as T;
  return allowed.includes(s) ? s : fallback;
};

/** A bound: empty or unreadable = automatic (undefined). */
export const parseBound = (v: unknown): number | undefined => {
  const s = str(v);
  if (s === '') return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
};

const parseJson = (v: unknown): unknown => {
  if (v && typeof v === 'object') return v;
  const s = str(v);
  if (!s) return undefined;
  try { return JSON.parse(s); } catch { return undefined; }
};

const objectOf = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});

const listOf = (v: unknown): Record<string, unknown>[] =>
  (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && !Array.isArray(x)) as Record<string, unknown>[] : []);

const TONES: readonly Tone[] = ['critical', 'warning', 'good', 'neutral'];
const tone = (v: unknown): Tone => pick(v, TONES, 'neutral');

/** A static value: number when it reads as one, else the text (an x category). */
const valueOf = (v: unknown): number | string | undefined => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  const s = str(v);
  if (s === '') return undefined;
  const n = Number(s);
  return Number.isFinite(n) && /^[-+]?\d/.test(s) && !/^\d{4}-\d{2}/.test(s) ? n : s;
};

export const parseBands = (v: unknown): { bands: BandDef[]; auto: boolean } => {
  if (str(v) === 'auto') return { bands: [], auto: true };
  const bands = listOf(parseJson(v)).flatMap((b): BandDef[] => {
    const low = str(b.low), high = str(b.high);
    if (!low || !high) return [];
    return [{ low, high, label: str(b.label) || undefined, series: str(b.series) || undefined, color: str(b.color) || undefined }];
  });
  return { bands, auto: false };
};

export const parseReferenceLines = (v: unknown): ReferenceLineDef[] =>
  listOf(parseJson(v)).flatMap((r): ReferenceLineDef[] => {
    const axis = pick(r.axis, ['y', 'y2', 'x'] as const, 'y');
    const field = axis === 'x' ? '' : str(r.field);
    const value = valueOf(r.value);
    if (!field && value === undefined) return [];
    if (axis !== 'x' && !field && typeof value !== 'number') return [];
    return [{ axis, value: field ? undefined : value, field: field || undefined, label: str(r.label) || undefined, tone: tone(r.tone) }];
  });

export const parseReferenceAreas = (v: unknown): ReferenceAreaDef[] =>
  listOf(parseJson(v)).flatMap((r): ReferenceAreaDef[] => {
    const axis = pick(r.axis, ['x', 'y', 'y2'] as const, 'y');
    const from = valueOf(r.from), to = valueOf(r.to);
    if (from === undefined && to === undefined) return [];
    if (axis !== 'x' && ((from !== undefined && typeof from !== 'number') || (to !== undefined && typeof to !== 'number'))) return [];
    return [{ axis, from, to, label: str(r.label) || undefined, tone: tone(r.tone) }];
  });

export const parseSeriesFormats = (v: unknown): Record<string, string> => {
  const raw = objectOf(parseJson(v));
  return Object.fromEntries(Object.entries(raw).filter(([k, f]) => k && typeof f === 'string' && f.trim()).map(([k, f]) => [k, String(f).trim()]));
};

const MARKS_ALLOWED: readonly Mark[] = ['bar', 'line', 'area', 'step'];
export const parseSeriesStyles = (v: unknown): Record<string, SeriesStyle> => {
  const raw = objectOf(parseJson(v));
  const out: Record<string, SeriesStyle> = {};
  Object.entries(raw).forEach(([k, s]) => {
    const o = objectOf(s);
    const mark = MARKS_ALLOWED.includes(o.mark as Mark) ? o.mark as Mark : undefined;
    const dash = o.dash === true || o.dash === 'true';
    if (k && (mark || dash)) out[k] = { ...(mark ? { mark } : {}), ...(dash ? { dash } : {}) };
  });
  return out;
};

/** Label rotation: 0 (default), or -90..90 in whole degrees. */
export const parseAngle = (v: unknown): number => {
  const n = Number(str(v));
  if (!Number.isFinite(n) || str(v) === '') return 0;
  return Math.max(-90, Math.min(90, Math.round(n)));
};

export const parseChartOptions = (p: Record<string, any> | undefined): ChartOptions => {
  const props = p || {};
  // The old switch stays the on/off: stacked='false' never stacks. stackMode chooses the FORM
  // (normal, 100 %, stream); set alone (layout JSON) it also switches stacking on.
  const explicitStack = pick(props.stackMode, ['none', 'normal', 'expand', 'stream'] as const, 'none');
  const stackMode: StackMode = props.stacked === 'false' || props.stacked === false ? 'none'
    : str(props.stackMode) && explicitStack === str(props.stackMode) ? explicitStack
      : props.stacked === 'true' ? 'normal' : 'none';
  const { bands, auto } = parseBands(props.bands);
  const eventsQuery = str(props.eventsQuery);
  return {
    orientation: pick(props.orientation, ['vertical', 'horizontal'] as const, 'vertical'),
    stackMode,
    donut: str(props.pieVariant) === 'donut',
    yScale: pick(props.yScale, ['linear', 'log'] as const, 'linear'),
    yMin: parseBound(props.yMin),
    yMax: parseBound(props.yMax),
    y2Min: parseBound(props.y2Min),
    y2Max: parseBound(props.y2Max),
    xSort: pick(props.xSort, ['', 'asc', 'desc', 'valueAsc', 'valueDesc'] as const, ''),
    xLabelAngle: parseAngle(props.xLabelAngle),
    valueLabels: pick(props.valueLabels, ['none', 'all', 'last'] as const, 'none'),
    zoom: pick(props.zoom, ['none', 'brush', 'drag'] as const, 'none'),
    tooltipSort: pick(props.tooltipSort, ['none', 'asc', 'desc'] as const, 'none'),
    tooltipTotal: isTrue(props.tooltipTotal),
    yFormat: str(props.yFormat),
    y2Format: str(props.y2Format),
    xFormat: str(props.xFormat),
    seriesFormats: parseSeriesFormats(props.seriesFormats),
    seriesStyles: parseSeriesStyles(props.seriesStyles),
    stableColors: str(props.colorScheme) === 'stable',
    bands,
    bandsAuto: auto,
    referenceLines: parseReferenceLines(props.referenceLines),
    referenceAreas: parseReferenceAreas(props.referenceAreas),
    events: eventsQuery
      ? {
          query: eventsQuery,
          timeField: str(props.eventsTimeField) || 'time',
          labelField: str(props.eventsLabelField) || 'label',
          endField: str(props.eventsEndField),
          toneField: str(props.eventsToneField)
        }
      : null,
    eventColumn: str(props.eventColumn),
    exportMenu: isTrue(props.exportMenu),
    pointClick: effectivePointClick(props),
    pointParam: str(props.pointParam)
  };
};

/** Suffixes of the chart page query (answer column names). */
export const BAND_LOW_SUFFIX = '__band_lo';
export const BAND_HIGH_SUFFIX = '__band_hi';
