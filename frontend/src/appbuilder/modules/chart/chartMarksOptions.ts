import type { FormatProfiles } from '../../utils/formatProfiles';
import type { FormatSpec } from '../../viz/seriesFormat';
import type { AxisScale, EventMark } from './chartData';
import type { ChartOptions, Mark, Tone } from './chartOptions';
import type { PlotMargin, VizTheme } from '../../viz/theme';
import type { TFunction } from 'i18next';
import type { axisScale } from './chartData';
import type { parseFormatSpec } from '../../viz/seriesFormat';
import type { SeriesDef } from './chartSeries';

/** Everything getChartMarks needs from the chart component: data, options, theme, axes, series and interaction handlers. */
export interface GetChartMarksOptions {
  isPie: boolean;
  pieData: any[];
  effectiveData: Record<string, any>[];
  effX: any;
  pieValueKey: string;
  margin: PlotMargin;
  opts: ChartOptions;
  theme: VizTheme;
  clickable: boolean;
  onPoint: (row: any, seriesKey: string | null, x?: unknown) => void;
  chosenX: Set<string>;
  DIMMED: number;
  formatText: (key: string) => string;
  formatValue: (key: string, value: unknown, row?: Record<string, unknown> | null) => string;
  t: TFunction<'translation', undefined>;
  richTooltip: boolean;
  tooltipElement: JSX.Element;
  tooltipProps: any;
  needsComposed: boolean;
  chartType: any;
  hasY2: boolean;
  stacked: boolean;
  horizontal: boolean;
  widestX: number;
  drawData: Record<string, any>[] | { __other__: number }[];
  stackOffset: 'expand' | 'wiggle' | 'silhouette';
  dragHandlers:
    | { onMouseDown: (e: any) => void; onMouseMove: (e: any) => void; onMouseUp: () => void; onMouseLeave: () => void }
    | { onMouseDown?: undefined; onMouseMove?: undefined; onMouseUp?: undefined; onMouseLeave?: undefined };
  showGrid: boolean;
  refAreas: { label: string; axis: 'x' | 'y' | 'y2'; from?: number | string; to?: number | string; tone: Tone }[];
  axisIds: { left: string; right: string } | { left?: undefined; right?: undefined };
  axisProps: {
    stroke: string;
    strokeWidth: 1;
    tick: { fill: string; fontSize: 11; fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' };
    tickLine: { stroke: string };
  };
  valueAxisProps: (
    scale: ReturnType<typeof axisScale>,
    spec: ReturnType<typeof parseFormatSpec>
  ) => {
    tick?: boolean;
    tickLine?: boolean;
    allowDataOverflow?: boolean;
    scale?: 'log';
    domain?: [number, number];
    ticks?: number[];
    tickFormatter: (value: any) => string;
  };
  yScale: AxisScale;
  leftSpec: FormatSpec;
  xAxisLabel: string;
  axisTitle: (text: string, position: 'insideBottom' | 'insideLeft' | 'insideRight', angle?: number) => JSX.Element;
  hasXFormatter: boolean;
  xText: (value: unknown) => string;
  angle: number;
  xBand: number;
  yAxisLabel: string;
  y2AxisLabel: any;
  y2Scale: AxisScale;
  rightSpec: FormatSpec;
  bandDefs: { key: string; color: string; name: string; axisId: string; low: string; high: string; label?: string; series?: string }[];
  seriesDefs: SeriesDef[] | { key: string; label: string; color: string }[];
  markOf: (key: string) => Mark;
  lineInterpolation: 'linear' | 'stepAfter' | 'monotone';
  seriesName: (key: string) => string;
  seriesChosen: (key: string) => boolean;
  activeDotFor: (s: SeriesDef) => any;
  valueLabelFor: (s: SeriesDef, mark: 'bar' | 'line' | 'area', inStack: boolean) => JSX.Element;
  chosen: boolean;
  xChosen: (raw: unknown) => boolean;
  y2Defs: SeriesDef[];
  y2ChartType: any;
  defaultMark: 'bar' | 'line' | 'area';
  thresholdDefs: { key: string; name: string; axisId: string; axis: 'y' | 'y2' | 'x'; value?: number | string; field?: string; label?: string; tone: Tone }[];
  staticLines: { label: string; axis: 'y' | 'y2' | 'x'; value?: number | string; field?: string; tone: Tone }[];
  profiles: FormatProfiles;
  eventInfo: { marks: EventMark[]; outside: number };
  drag: { a: any; b: any };
  needDirectLabels: boolean;
  directLabels: (chartProps: any) => JSX.Element;
}
