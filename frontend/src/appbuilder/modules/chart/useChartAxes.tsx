import type { VizTheme } from '../../viz/theme';
import type { ChartOptions } from './chartOptions';
import type { usePagePresentation } from '../../utils/usePagePresentation';
import type { TFunction } from 'i18next';
import type { ContainerComponent } from '../../types/component';
import { useMemo } from 'react';
import { autoBands, axisScale, bandValue, eventMarks, forLogAxis } from './chartData';
import { formatBySpec, parseFormatSpec } from '../../viz/seriesFormat';
import { usePageQuery } from '../../hooks/usePageData';
import { resolveI18n } from '../../utils/textResolve';
import { applyFormat, toNumber } from '../../viz';
import { OTHER_KEY, MAX_PIE_SLICES } from './chartPlotConstants';
import type { SeriesDef } from './chartSeries';

interface UseChartAxesOptions {
  presentation: ReturnType<typeof usePagePresentation>;
  seriesField: any;
  valueField: any;
  opts: ChartOptions;
  y2Fields: string[];
  columnMeta: Map<string, { label?: string; format?: string; role?: string; offset?: string; }>;
  seriesDefs: SeriesDef[] | { key: string; label: string; color: string; }[];
  y2Defs: SeriesDef[];
  xDisplay: (value: unknown) => string;
  component: ContainerComponent;
  isPie: boolean;
  plotData: Record<string, any>[] | { __other__: number; }[];
  zoomRange: [number, number];
  theme: VizTheme;
  t: TFunction<"translation", undefined>;
  hasY2: boolean;
  horizontal: boolean;
  effX: any;
  effY: string[];
  effectiveData: Record<string, any>[];
  labelFrom: (entryKey: string) => string;
  colorFor: (entryKey: string, index: number) => string;
  otherLabel: string;
  stacked: boolean;
  stackable: boolean;
}

export function useChartAxes({
  presentation,
  seriesField,
  valueField,
  opts,
  y2Fields,
  columnMeta,
  seriesDefs,
  y2Defs,
  xDisplay,
  component,
  isPie,
  plotData,
  zoomRange,
  theme,
  t,
  hasY2,
  horizontal,
  effX,
  effY,
  effectiveData,
  labelFrom,
  colorFor,
  otherLabel,
  stacked,
  stackable,
}: UseChartAxesOptions) {
  const profiles = presentation.formatProfiles || {};
  const longValue = seriesField && valueField ? valueField : '';
  const formatText = (key: string): string =>
    opts.seriesFormats[key] || (y2Fields.includes(key) ? opts.y2Format : opts.yFormat)
      || String(columnMeta.get(longValue || key)?.format || '');
  const formatValue = (key: string, value: unknown, row?: Record<string, unknown> | null): string =>
    formatBySpec(value, parseFormatSpec(formatText(key)),
      () => (Array.isArray(value) ? value.map((v) => applyFormat(v, 'decimal', 2)).join(' – ') : applyFormat(value, 'decimal', 2)),
      { profiles, row });
  /** One format for an axis: its own setting, else the format all its series share. */
  const axisSpec = (own: string, keys: string[]) => {
    const explicit = parseFormatSpec(own);
    if (explicit) return explicit;
    const texts = Array.from(new Set(keys.map(formatText)));
    return texts.length === 1 ? parseFormatSpec(texts[0]) : null;
  };
  const leftSpec = axisSpec(opts.yFormat, seriesDefs.map((s) => s.key));
  const rightSpec = axisSpec(opts.y2Format, y2Defs.map((s) => s.key));
  const xSpec = parseFormatSpec(opts.xFormat);
  const xText = (value: unknown): string => (xSpec ? formatBySpec(value, xSpec, () => String(value ?? ''), { profiles }) : xDisplay(value));
  const hasXFormatter = !!xSpec || component.properties?.xValueType === 'timestamp';

  // ---- log axis: a value <= 0 cannot be drawn and becomes a gap (with a note, never silently)
  const logInfo = useMemo(
    () => (opts.yScale === 'log' && !isPie ? forLogAxis(plotData, seriesDefs.map((s) => s.key)) : null),
    [opts.yScale, isPie, plotData, seriesDefs]
  );
  const fullData = logInfo ? logInfo.rows : plotData;
  // ---- drag zoom: only the selected x range is drawn
  const zoomed = opts.zoom === 'drag' && zoomRange && fullData.length > 1;
  const drawData = zoomed ? fullData.slice(zoomRange![0], zoomRange![1] + 1) : fullData;

  // ---- band, thresholds, events
  const allDefs = [...seriesDefs, ...y2Defs];
  const bandDefs = useMemo(() => {
    if (isPie) return [];
    const raw = opts.bandsAuto ? autoBands(plotData, allDefs.map((s) => s.key).filter((k) => k !== OTHER_KEY), longValue || undefined) : opts.bands;
    return raw.map((b, i) => {
      const owner = allDefs.find((s) => s.key === b.series);
      const onRight = !!owner && y2Defs.some((d) => d.key === owner.key);
      return {
        ...b,
        key: `${b.low}|${b.high}|${i}`,
        color: b.color || owner?.color || theme.ink.muted,
        name: b.label
          ? resolveI18n(b.label, t)
          : owner
            ? t('widget.chart.bandOf', { defaultValue: '{{series}}: usual range', series: owner.label })
            : t('widget.chart.band', { defaultValue: 'Usual range' }),
        axisId: hasY2 ? (onRight ? 'right' : 'left') : undefined
      };
    });
  }, [isPie, opts.bandsAuto, opts.bands, plotData, allDefs.map((s) => `${s.key}:${s.color}`).join(','), longValue, hasY2, theme, t]);
  const thresholdDefs = isPie || horizontal ? [] : opts.referenceLines.filter((r) => r.field).map((r, i) => ({
    ...r,
    key: `${r.field}|${i}`,
    name: r.label ? resolveI18n(r.label, t) : String(r.field),
    axisId: hasY2 ? (r.axis === 'y2' ? 'right' : 'left') : undefined
  }));
  const staticLines = isPie ? [] : opts.referenceLines.filter((r) => !r.field).map((r) => ({ ...r, label: r.label ? resolveI18n(r.label, t) : undefined }));
  const refAreas = isPie ? [] : opts.referenceAreas.map((r) => ({ ...r, label: r.label ? resolveI18n(r.label, t) : undefined }));
  const eventsQuery = usePageQuery(opts.events?.query || null);
  const eventInfo = useMemo(
    () => (!isPie && (opts.events || opts.eventColumn)
      ? eventMarks(drawData.map((r) => r?.[effX]), effX, drawData, opts.eventColumn, opts.events, eventsQuery.data)
      : { marks: [], outside: 0 }),
    [isPie, opts.events, opts.eventColumn, drawData, effX, eventsQuery.data]
  );

  /** Values an axis has to show besides its series: band edges, thresholds, reference values. */
  const extraAxisValues = (side: 'left' | 'right'): number[] => {
    const out: number[] = [];
    const mine = (axisId?: string) => (side === 'left' ? axisId !== 'right' : axisId === 'right');
    bandDefs.filter((b) => mine(b.axisId)).forEach((b) => drawData.forEach((r) => {
      const v = bandValue(r, b);
      if (v) out.push(v[0], v[1]);
    }));
    thresholdDefs.filter((d) => mine(d.axisId)).forEach((d) => drawData.forEach((r) => {
      const n = toNumber(r?.[d.field!]);
      if (n !== null) out.push(n);
    }));
    const axis = side === 'left' ? 'y' : 'y2';
    staticLines.filter((r) => r.axis === axis && typeof r.value === 'number').forEach((r) => out.push(r.value as number));
    refAreas.filter((r) => r.axis === axis).forEach((r) => [r.from, r.to].forEach((v) => { if (typeof v === 'number') out.push(v); }));
    return out;
  };

  // Our own round ticks for the right-hand axis
  const y2Scale = useMemo(() => {
    if (!hasY2) return null;
    const values: number[] = [];
    drawData.forEach((row) => {
      y2Defs.forEach((d) => {
        const n = toNumber(row?.[d.key]);
        if (n !== null) values.push(n);
      });
    });
    return axisScale([...values, ...extraAxisValues('right')], { min: opts.y2Min, max: opts.y2Max });
  }, [hasY2, y2Defs, drawData, opts.y2Min, opts.y2Max, bandDefs, thresholdDefs.length, JSON.stringify(staticLines), JSON.stringify(refAreas)]);

  // Pie segments: at most six, the rest bundled.
  const { pieData, pieNote, pieValueKey } = useMemo<{
    pieData: any[];
    pieNote: string | undefined;
    pieValueKey: string;
  }>(() => {
    if (!isPie) return { pieData: [] as any[], pieNote: undefined, pieValueKey: '' };
    const valueKey = effY[0] || '';
    const slices = effectiveData.map((row, i) => {
      // The raw value of the x column is the code; name and colour hang off it.
      const raw = String(row?.[effX] ?? `#${i + 1}`);
      return {
        name: labelFrom(raw),
        value: toNumber(row?.[valueKey]) ?? 0,
        color: colorFor(raw, i),
        raw: row?.[effX]
      };
    });
    if (slices.length <= MAX_PIE_SLICES) return { pieData: slices, pieNote: undefined, pieValueKey: valueKey };
    const kept = slices.slice(0, MAX_PIE_SLICES);
    const rest = slices.slice(MAX_PIE_SLICES);
    return {
      pieData: [
        ...kept,
        { name: otherLabel, value: rest.reduce((s, r) => s + r.value, 0), color: theme.deemphasis, raw: OTHER_KEY }
      ] as typeof slices,
      pieNote: t('widget.chart.slicesBundled', {
        defaultValue: '{{n}} more slices bundled into "{{other}}" - a pie is no good for many values.',
        n: rest.length,
        other: otherLabel
      }),
      pieValueKey: valueKey
    };

  }, [isPie, effectiveData, effX, effY.join(','), colorFor, labelFrom, theme.deemphasis, otherLabel, t]);

  // Exactly ONE y axis, ticks on round steps.
  const yScale = useMemo(() => {
    if (isPie || seriesDefs.length === 0) return null;
    const values: number[] = [];
    drawData.forEach((row) => {
      if (stacked) {
        const sum = seriesDefs.reduce((s, d) => s + (toNumber(row?.[d.key]) ?? 0), 0);
        values.push(sum);
      } else {
        seriesDefs.forEach((d) => {
          const n = toNumber(row?.[d.key]);
          if (n !== null) values.push(n);
        });
      }
    });
    return axisScale([...values, ...extraAxisValues('left')], {
      scale: opts.yScale,
      min: opts.yMin,
      max: opts.yMax,
      stack: stackable ? opts.stackMode : 'none'
    });
  }, [isPie, seriesDefs, drawData, stacked, stackable, opts.yScale, opts.yMin, opts.yMax, opts.stackMode,
    bandDefs, thresholdDefs.length, JSON.stringify(staticLines), JSON.stringify(refAreas)]);

  return {
    pieData,
    bandDefs,
    thresholdDefs,
    formatText,
    pieValueKey,
    eventInfo,
    formatValue,
    hasXFormatter,
    xText,
    allDefs,
    drawData,
    profiles,
    zoomed,
    refAreas,
    yScale,
    leftSpec,
    y2Scale,
    rightSpec,
    staticLines,
    logInfo,
    fullData,
    pieNote,
  };
}
