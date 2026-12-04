import type { VizTheme } from '../../viz/theme';
import type { CrossFilter } from '../../crossfilter/model';
import type { ChartOptions } from './chartOptions';
import type { PageQueryHandle } from '../../hooks/usePageData';
import type { TFunction } from 'i18next';
import type { ContainerComponent } from '../../types/component';
import { useCallback, useMemo } from 'react';
import { sortRows, LONG_SEP } from './chartData';
import { stableSlot } from '../../viz/stableColors';
import { seriesColor, toNumber } from '../../viz';
import { pivotLongFormat, mergeSameX } from './longFormat';
import { useMappingItems } from '../../services/mappingListCache';
import { buildSeriesMapping } from './seriesMapping';
import { SAMPLE_DATA } from './chartSampleData';
import type { SeriesDef } from './chartSeries';
import { MAX_SERIES, OTHER_KEY } from './chartPlotConstants';

interface UseChartSeriesOptions {
  pageQuery: PageQueryHandle;
  parseNumericFields: (rows: any[]) => any[];
  data: any[];
  error: string;
  component: ContainerComponent;
  xField: any;
  yFields: string[];
  editMode: boolean;
  opts: ChartOptions;
  crossFilters: CrossFilter[];
  y2Fields: string[];
  colors: string[];
  theme: VizTheme;
  seriesName: (key: string) => string;
  seriesLabels: Record<string, string>;
  t: TFunction<"translation", undefined>;
  pageId: number;
  chartType: any;
  otherLabel: string;
}

export function useChartSeries({
  pageQuery,
  parseNumericFields,
  data,
  error,
  component,
  xField,
  yFields,
  editMode,
  opts,
  crossFilters,
  y2Fields,
  colors,
  theme,
  seriesName,
  seriesLabels,
  t,
  pageId,
  chartType,
  otherLabel,
}: UseChartSeriesOptions) {
  const sourceData = pageQuery.exists ? parseNumericFields(pageQuery.data) : data;
  const effectiveError = pageQuery.exists ? pageQuery.error : error;
  const merge = component.properties?.mergeSameX === true || component.properties?.mergeSameX === 'true';
  const y2List: string[] = String(component.properties?.y2Fields || '').split(',').map((f: string) => f.trim()).filter(Boolean);
  const rawData = sourceData.length > 0
    ? (merge ? mergeSameX(sourceData, xField, [...yFields, ...y2List]) : sourceData)
    : (editMode ? SAMPLE_DATA : []);

  // Long ("tidy") format: one row per point AND series, as SQL with GROUP BY
  // naturally produces (x | series | value). Recharts needs wide format, so
  // here one row per x value with one column per series is built.
  const seriesField = component.properties?.seriesField || '';
  const valueField = component.properties?.valueField || '';
  // bands="auto" in long format: the band edges of each group travel with the pivot
  const longExtras = opts.bandsAuto && seriesField && valueField ? [`${valueField}__band_lo`, `${valueField}__band_hi`] : [];
  const { data: pivotedData, series: pivotSeries } = useMemo(
    () => pivotLongFormat(rawData, xField, seriesField, valueField, longExtras),
    [rawData, seriesField, valueField, xField, longExtras.join(',')]
  );
  const effX = xField || (pivotedData.length ? Object.keys(pivotedData[0])[0] : 'x');
  // Cross-filters set by THIS chart: the chosen x values / series stay full, the rest is dimmed (a time bucket by its start).
  const ownCross = crossFilters.filter((f) => f.sourceId === component.id);
  const chosenX = new Set(ownCross.filter((f) => f.field === effX).map((f) => (f.range ? f.range.from : String(f.value))));
  const chosenSeries = new Set(ownCross.filter((f) => !!seriesField && f.field === seriesField).map((f) => String(f.value)));
  const chosen = chosenX.size > 0 || chosenSeries.size > 0;
  const xChosen = (raw: unknown) => chosenX.size === 0 || chosenX.has(String(raw));
  const seriesChosen = (key: string) => chosenSeries.size === 0 || chosenSeries.has(key);
  const DIMMED = 0.28;
  // Columns that feed a mark of their own (band edges, thresholds) are no series.
  const overlayColumns = new Set<string>([
    ...opts.bands.flatMap(b => [b.low, b.high]),
    ...opts.referenceLines.flatMap(r => (r.field ? [r.field] : []))
  ]);
  const isOverlayColumn = (k: string) => overlayColumns.has(k) || k.includes(LONG_SEP)
    || (opts.bandsAuto && (k.endsWith('__band_lo') || k.endsWith('__band_hi')));
  const effY = (pivotSeries.length > 0
    // long format: a series value named as a band edge / threshold column feeds that mark, not a line of its own
    ? pivotSeries.filter(k => !overlayColumns.has(k))
    : yFields.length > 0
      ? yFields
      : (pivotedData.length ? Object.keys(pivotedData[0]).filter(k => k !== effX && typeof pivotedData[0][k] === 'number' && !isOverlayColumn(k)) : [])
  ).filter(f => !y2Fields.includes(f));
  // x order: as delivered (default) or sorted in the chart
  const effectiveData = useMemo(
    () => sortRows(pivotedData, effX, [...effY, ...y2Fields], opts.xSort),
    [pivotedData, effX, effY.join(','), y2Fields.join(','), opts.xSort]
  );

  /** Colour of a series: a custom list wins, otherwise a fixed palette slot. */
  const colorAt = useCallback(
    (index: number) => (colors.length > 0 ? colors[index % colors.length] : seriesColor(theme, index)),

    [component.properties?.colors, theme]
  );

  /**
   * The tile's optional mapping list: when set, x or series values are codes whose label and colour come from the list
   * instead of the SQL and the palette. Without it `mapping` is null and the chart renders as before.
   */
  const mappingListId = (component.properties?.mappingListId || '').trim();
  const mappingEntries = useMappingItems(mappingListId);
  const assignment = useMemo(() => buildSeriesMapping(mappingEntries), [mappingEntries]);

  /**
   * Label for a raw key. Without a mapping this is the key itself - that is,
   * the column name or the series value as before.
   */
  const labelFrom = useCallback(
    // Legend and tooltip name a series alike: the mapping list, else seriesLabels, else the column.
    (entryKey: string) => (assignment ? assignment.label(entryKey) : seriesName(entryKey)),
    [assignment, seriesLabels, t]
  );

  /** Colour of a mark. TWO colour models meet here. */
  /*
   * colorScheme=stable: a THIRD model between the two - the value colours, but
   * without a maintained list: the same series value gets the same palette
   * slot in every chart of this page (viz/stableColors). The mapping list still
   * wins; without the option the position colours as before.
   */
  const stableScope = `page:${pageId ?? 'current'}`;
  const colorFor = useCallback(
    (entryKey: string, index: number) => {
      const listed = assignment?.color(entryKey);
      if (listed) return listed;
      if (opts.stableColors) {
        const palette = colors.length > 0 ? colors : theme.categorical;
        return palette[stableSlot(stableScope, entryKey, palette.length)];
      }
      return colorAt(index);
    },
    [assignment, colorAt, opts.stableColors, stableScope, component.properties?.colors, theme]
  );

  const isPie = chartType === 'pie';

  // Series (bar/line/area): fixed order; from nine on they are bundled.
  const { seriesDefs, plotData, seriesNote } = useMemo(() => {
    if (isPie) return { seriesDefs: [] as SeriesDef[], plotData: effectiveData, seriesNote: undefined as string | undefined };
    if (effY.length <= MAX_SERIES) {
      return {
        // The key stays the RAW value - it is the dataKey by which recharts
        // finds the numbers. Only the label is resolved.
        seriesDefs: effY.map((f, i) => ({ key: f, label: labelFrom(f), color: colorFor(f, i) })),
        plotData: effectiveData,
        seriesNote: undefined
      };
    }
    const kept = effY.slice(0, MAX_SERIES);
    const rest = effY.slice(MAX_SERIES);
    const bundled = effectiveData.map((row) => ({
      ...row,
      [OTHER_KEY]: rest.reduce((sum, f) => sum + (toNumber(row?.[f]) ?? 0), 0)
    }));
    return {
      seriesDefs: [
        ...kept.map((f, i) => ({ key: f, label: labelFrom(f), color: colorFor(f, i) })),
        // "Other" is context, not another palette slot
        { key: OTHER_KEY, label: otherLabel, color: theme.deemphasis }
      ],
      plotData: bundled,
      seriesNote: t('widget.chart.seriesBundled', {
        defaultValue: '{{n}} more series bundled into "{{other}}" (at most {{max}} colours).',
        n: rest.length,
        other: otherLabel,
        max: MAX_SERIES
      })
    };

  }, [isPie, effY.join(','), effectiveData, colorFor, labelFrom, theme.deemphasis, otherLabel, t]);

  // Series on the second axis: colour slots continue AFTER the primary series
  // (colour follows the entity, not the axis).
  const y2Defs = useMemo<SeriesDef[]>(() => {
    if (isPie || y2Fields.length === 0) return [];
    return y2Fields.map((f, i) => ({
      key: f,
      label: labelFrom(f),
      color: colorFor(f, seriesDefs.length + i)
    }));

  }, [isPie, y2Fields.join(','), seriesDefs.length, colorFor, labelFrom]);

  const hasY2 = y2Defs.length > 0;
  /** Lying bars: only for bar charts with one axis (a lying chart has no "right"). */
  const horizontal = opts.orientation === 'horizontal' && !isPie && !hasY2 && chartType !== 'line' && chartType !== 'area';
  /** Stack offset of bars/areas: 100 % (expand) or stream; lines are never stacked. */
  const stackable = chartType !== 'line';
  const stackOffset: 'expand' | 'wiggle' | 'silhouette' | undefined = !stackable ? undefined
    : opts.stackMode === 'expand' ? 'expand'
      : opts.stackMode === 'stream' ? (chartType === 'area' ? 'wiggle' : 'silhouette') : undefined;

  return {
    seriesField,
    valueField,
    seriesDefs,
    y2Defs,
    isPie,
    plotData,
    hasY2,
    horizontal,
    effX,
    effY,
    effectiveData,
    labelFrom,
    colorFor,
    stackable,
    chosenX,
    DIMMED,
    stackOffset,
    seriesChosen,
    chosen,
    xChosen,
    effectiveError,
    rawData,
    seriesNote,
  };
}
