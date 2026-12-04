/**
 * Chart renderer properties the builder writes, limited to the documented renderer props (modules/chart/chartOptions.ts).
 * A flag set to false hides its control and writes nothing.
 */
export const RENDERER = {
  /** pointClick: '' | 'drill' | 'select' | 'param' (contract v1) */
  pointClick: true,
  /** bands: 'auto' = <id>__band_lo / <id>__band_hi of the chart query */
  band: true,
  /** referenceLines: JSON [{ axis: 'y', value, label, tone }] */
  thresholds: true,
  /** orientation: 'vertical' | 'horizontal' */
  orientation: true,
  /** stackMode: 'none' | 'normal' | 'expand' */
  stackMode: true,
  /** yScale: 'linear' | 'log', yMin / yMax */
  yScale: true,
  /** valueLabels: 'none' | 'all' | 'last' */
  valueLabels: true,
  /** zoom: 'none' | 'brush' | 'drag' */
  zoom: true,
  /** seriesFormats: JSON { column: format }, yFormat: format (format vocabulary) */
  formats: true,
  /** exportMenu: 'true' */
  exportMenu: true,
  /** colorScheme: '' | 'stable' (same colour per series value on the page) */
  colorScheme: true,
  /** seriesStyles: JSON { column: { mark?, dash? } } - comparison series dashed */
  seriesStyles: true,
  /** xFormat: date | datetime | month for a time x */
  xFormat: true,
  /** pieVariant: 'pie' | 'donut' */
  donut: true
};
