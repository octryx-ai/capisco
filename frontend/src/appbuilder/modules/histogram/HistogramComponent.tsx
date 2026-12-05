import { pinnedColor } from '../vizkit/colors';
import { textMap } from '../vizkit/options';
import { useChartBoxSize } from '../vizkit/useChartBoxSize';
import { useDatasetWidgetRows } from '../vizkit/useDatasetWidgetRows';
import { SAMPLE_DATA } from './histogramSampleData';
import { barPath } from './barPath';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, tooltipStyle, useVizTheme, MARKS, seriesColor, axisTick, niceTicks, formatNumber, formatPercent, toNumber, tabularNums } from '../../viz';
import type { LegendEntry, TableColumn } from '../../viz';
import { fieldLabel } from '../../utils/fieldLabels';
import { uiLocale } from '../../../utils/intlLocale';
import { showSummary } from '../widgetSummary';

/**
 * Distribution of a numeric field (bins formed in the browser). Its own SVG rather than recharts: the count
 * axis needs a real, clean log option (on a logarithmic scale recharts produces unusable values for bins
 * with a count of 0), and the bar width has to stay hard-limited to 24px.
 */

/** Groups drawn separately by default; maxGroups raises it up to the eight categorical colours. */
const DEFAULT_GROUPS = 4;
/**
 * Internal sentinel for the bundled rest. The label the user reads comes from
 * the translation, so the token itself must not carry a language.
 */
const OTHER = '__other__';
const MAX_BINS = 200;

interface Bin {
  lo: number;
  hi: number;
  total: number;
  byGroup: Record<string, number>;
}

export const HistogramComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const otherLabel = t('widget.otherCategory', { defaultValue: 'Other' });
  /** The bundled rest is a token in the model; only here does it become a word. */
  const groupLabel = (group: string): string => (group === OTHER ? otherLabel : group);
  const theme = useVizTheme();
  const props = component.properties || {};

  const groupField = props.groupField || '';
  const colorMap = useMemo(() => textMap(props.colorMap), [props.colorMap]);
  const groupMode = (props.groupMode || 'stacked') as 'stacked' | 'overlay';
  const logScale = props.logScale === 'true';
  const showMarkers = props.showMarkers !== 'false';
  const binsWanted = Math.max(1, Math.min(MAX_BINS, parseInt(props.bins || '20', 10) || 20));
  const binWidthWanted = Math.max(0, Number(String(props.binWidth || '0').replace(',', '.')) || 0);
  const dataLimit = Math.max(1, parseInt(props.dataLimit || '20000', 10) || 20000);
  const groupCeiling = Math.max(1, Math.min(theme.categorical.length, parseInt(props.maxGroups || '', 10) || DEFAULT_GROUPS));

  const { rows, loading, error } = useDatasetWidgetRows(component, editMode, SAMPLE_DATA, 20000);
  const valueField = props.valueField || 'amount';

  // ---------------------------------------------------------------- Bins
  const model = useMemo(() => {
    const values: Array<{ v: number; g: string }> = [];
    let lo = Infinity;
    let hi = -Infinity;
    let sum = 0;
    rows.forEach(r => {
      const v = toNumber(r?.[valueField]);
      if (v === null) return;
      const g = groupField ? String(r?.[groupField] ?? '-') : '';
      values.push({ v, g });
      if (v < lo) lo = v;
      if (v > hi) hi = v;
      sum += v;
    });
    const n = values.length;
    if (n === 0) {
      return {
        bins: [] as Bin[],
        groups: [] as string[],
        colorOrder: [] as string[],
        dropped: 0,
        n: 0,
        mean: 0,
        median: 0,
        lo: 0,
        hi: 0,
        maxTotal: 0,
        maxSingle: 0,
        binCapped: false
      };
    }

    // Groups: the most frequent (maxGroups, default four) stay separate, the rest is bundled.
    // Selection by frequency, colour by name.
    const counts = new Map<string, number>();
    if (groupField) values.forEach(e => counts.set(e.g, (counts.get(e.g) || 0) + 1));
    const ranked = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const kept = new Set(ranked.slice(0, groupCeiling).map(([name]) => name));
    const dropped = Math.max(0, ranked.length - kept.size);
    const colorOrder = Array.from(kept).sort((a, b) => a.localeCompare(b, uiLocale()));
    const groups = groupField ? [...colorOrder, ...(dropped > 0 ? [OTHER] : [])] : [''];

    // Binning: a fixed width takes precedence over the bin count
    let start = lo;
    let width: number;
    let count: number;
    let binCapped = false;
    if (hi === lo) {
      width = 1;
      count = 1;
      start = lo - 0.5;
    } else if (binWidthWanted > 0) {
      width = binWidthWanted;
      start = Math.floor(lo / width) * width;
      count = Math.ceil((hi - start) / width) || 1;
      if (count > MAX_BINS) {
        count = MAX_BINS;
        width = (hi - start) / MAX_BINS;
        binCapped = true;
      }
    } else {
      count = binsWanted;
      width = (hi - lo) / count;
    }

    const bins: Bin[] = Array.from({ length: count }, (_v, i) => ({
      lo: start + i * width,
      hi: start + (i + 1) * width,
      total: 0,
      byGroup: {} as Record<string, number>
    }));

    values.forEach(e => {
      let idx = Math.floor((e.v - start) / width);
      if (idx < 0) idx = 0;
      if (idx >= count) idx = count - 1;
      const bin = bins[idx];
      const g = groupField ? (kept.has(e.g) ? e.g : OTHER) : '';
      bin.total += 1;
      bin.byGroup[g] = (bin.byGroup[g] || 0) + 1;
    });

    const sorted = values.map(e => e.v).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

    let maxTotal = 0;
    let maxSingle = 0;
    bins.forEach(b => {
      if (b.total > maxTotal) maxTotal = b.total;
      groups.forEach(g => {
        const c = b.byGroup[g] || 0;
        if (c > maxSingle) maxSingle = c;
      });
    });

    return { bins, groups, colorOrder, dropped, n, mean: sum / n, median, lo: bins[0].lo, hi: bins[bins.length - 1].hi, maxTotal, maxSingle, binCapped };
  }, [rows, valueField, groupField, binsWanted, binWidthWanted, groupCeiling]);

  const colorOf = useCallback(
    (group: string): string => {
      if (!groupField) return seriesColor(theme, 0);
      if (group === OTHER) return theme.deemphasis;
      const idx = model.colorOrder.indexOf(group);
      return pinnedColor(theme, colorMap, group) ?? seriesColor(theme, idx < 0 ? 0 : idx);
    },
    [groupField, model.colorOrder, theme, colorMap]
  );

  // ---------------------------------------------------------------- Geometry
  const { ref: boxRef, size } = useChartBoxSize();
  const margin = { top: 14, right: 12, bottom: 32, left: 52 };
  const plotW = Math.max(0, size.w - margin.left - margin.right);
  const plotH = Math.max(0, size.h - margin.top - margin.bottom);

  // The count axis starts at zero - bars carry magnitude.
  const yMax = groupField && groupMode === 'overlay' ? model.maxSingle : model.maxTotal;

  const yScale = useMemo(() => {
    if (logScale) {
      // log(1+x) keeps bins with a count of 0 on the baseline
      const top = Math.log10(1 + Math.max(1, yMax));
      const ticks: number[] = [0];
      for (let p = 0; Math.pow(10, p) <= Math.max(1, yMax); p += 1) ticks.push(Math.pow(10, p));
      // Only label the maximum when it does not sit on top of the last power
      // of ten - two ticks a few pixels apart overlap.
      const last = ticks[ticks.length - 1];
      if (yMax > last && (Math.log10(1 + yMax) - Math.log10(1 + last)) / (top || 1) > 0.12) {
        ticks.push(yMax);
      }
      return {
        ticks,
        toPx: (v: number) => margin.top + plotH - (Math.log10(1 + Math.max(0, v)) / (top || 1)) * plotH
      };
    }
    const ticks = niceTicks(0, Math.max(1, yMax), 5);
    const top = ticks[ticks.length - 1] || 1;
    return { ticks, toPx: (v: number) => margin.top + plotH - (Math.max(0, v) / top) * plotH };
  }, [logScale, yMax, plotH, margin.top]);

  const xToPx = useCallback(
    (v: number) => {
      const span = model.hi - model.lo || 1;
      return margin.left + ((v - model.lo) / span) * plotW;
    },

    [model.lo, model.hi, plotW, margin.left]
  );

  const band = model.bins.length > 0 ? plotW / model.bins.length : 0;
  const barW = Math.max(1, Math.min(MARKS.barMaxThickness, band - MARKS.surfaceGap));
  const xTicks = useMemo(() => niceTicks(model.lo, model.hi, 7), [model.lo, model.hi]);

  // ------------------------------------------------------------------ Tooltip
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const onMove = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      const el = svgRef.current;
      if (!el || band <= 0) return;
      const rect = el.getBoundingClientRect();
      const mx = event.clientX - rect.left - margin.left;
      // Nearest bin instead of pixel hunting: the full band is the hit area
      const idx = Math.floor(mx / band);
      setHover(idx >= 0 && idx < model.bins.length ? idx : null);
    },

    [band, model.bins.length, margin.left]
  );

  // ---------------------------------------------------------------- Frame details
  const legend: LegendEntry[] = useMemo(
    () => (groupField ? model.groups.map(g => ({ label: groupLabel(g), color: colorOf(g) })) : []),
    [groupField, model.groups, colorOf]
  );

  const subtitle = [
    valueField,
    'n = ' + formatNumber(model.n),
    t('widget.histogram.meanOf', { defaultValue: 'Mean {{value}}', value: axisTick(model.mean) }),
    t('widget.histogram.medianOf', { defaultValue: 'Median {{value}}', value: axisTick(model.median) }),
    t('widget.histogram.binCount', { defaultValue: '{{n}} bins', n: model.bins.length }) +
      (logScale ? t('widget.histogram.logSuffix', { defaultValue: ', count logarithmic' }) : '')
  ].join(' · ');

  const notes: string[] = [];
  if (rows.length >= dataLimit) {
    notes.push(
      t('widget.histogram.capped', {
        defaultValue: 'Truncated: bins built over the {{n}} rows loaded (limit {{limit}}) - further rows are not included.',
        n: formatNumber(rows.length),
        limit: formatNumber(dataLimit)
      })
    );
  }
  if (model.dropped > 0) {
    notes.push(
      t('widget.groupsBundled', {
        defaultValue: '{{n}} more groups are bundled into "{{other}}" (at most {{max}} groups).',
        n: model.dropped,
        other: otherLabel,
        max: groupCeiling
      })
    );
  }
  if (model.binCapped) {
    notes.push(
      t('widget.histogram.binWidthRaised', {
        defaultValue: 'Bin width increased: more than {{max}} bins cannot be drawn.',
        max: MAX_BINS
      })
    );
  }

  const tableColumns: TableColumn[] = [
    { key: 'binRange', label: t('widget.histogram.binColumn', { defaultValue: 'Bin (from – to)' }), align: 'left' },
    ...(groupField ? model.groups.map((g, i) => ({ key: 'g' + i, label: groupLabel(g), align: 'right' as const, format: 'integer' })) : []),
    { key: 'count', label: t('widget.count', { defaultValue: 'Count' }), align: 'right', format: 'integer' },
    { key: 'share', label: t('widget.share', { defaultValue: 'Share' }), align: 'right', format: 'percent' }
  ];
  const tableRows = useMemo(
    () =>
      model.bins.map(b => {
        const row: any = {
          binRange: axisTick(b.lo) + ' – ' + axisTick(b.hi),
          count: b.total,
          share: model.n > 0 ? b.total / model.n : 0
        };
        if (groupField)
          model.groups.forEach((g, i) => {
            row['g' + i] = b.byGroup[g] || 0;
          });
        return row;
      }),
    [model.bins, model.groups, model.n, groupField]
  );

  const hoverBin = hover !== null ? model.bins[hover] : null;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        padding: 8,
        boxSizing: 'border-box',
        background: theme.surface,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)'
      }}
    >
      <ChartFrame
        theme={theme}
        title={resolveI18n(component.content, t) || t('widget.histogram.title', { defaultValue: 'Distribution' })}
        showSummary={showSummary(component.properties)}
        summary={subtitle}
        legend={legend}
        loading={loading}
        error={error}
        empty={model.bins.length === 0 && !loading}
        emptyText={t('widget.noUsableValues', { defaultValue: 'No usable values' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100%', minHeight: 0 }}>
          {size.w > 0 && size.h > 0 && model.bins.length > 0 && plotW > 0 && plotH > 0 && (
            <svg ref={svgRef} width={size.w} height={size.h} onMouseMove={onMove} onMouseLeave={() => setHover(null)} style={{ display: 'block' }}>
              {/* Grid and count axis */}
              {yScale.ticks.map(v => {
                const y = yScale.toPx(v);
                return (
                  <g key={'y' + v}>
                    <line x1={margin.left} x2={margin.left + plotW} y1={y} y2={y} stroke={theme.grid} strokeWidth={MARKS.gridWidth} />
                    <text x={margin.left - 8} y={y + 3} textAnchor="end" fontSize={MARKS.axisFontSize} fill={theme.ink.secondary} style={tabularNums as any}>
                      {axisTick(v)}
                    </text>
                  </g>
                );
              })}
              <line
                x1={margin.left}
                x2={margin.left + plotW}
                y1={margin.top + plotH}
                y2={margin.top + plotH}
                stroke={theme.axis}
                strokeWidth={MARKS.gridWidth}
              />

              {/* Highlighted bin: full band height as hit area */}
              {hover !== null && band > 0 && <rect x={margin.left + hover * band} y={margin.top} width={band} height={plotH} fill={theme.plane} />}

              {/* Bars: max. 24px wide, 4px radius on top, 2px gap */}
              {model.bins.map((b, i) => {
                const x = margin.left + i * band + (band - barW) / 2;
                const base = margin.top + plotH;
                if (!groupField) {
                  const y = yScale.toPx(b.total);
                  const h = base - y;
                  if (h <= 0) return null;
                  return <path key={'b' + i} d={barPath(x, y, barW, h, MARKS.barRadius)} fill={colorOf('')} />;
                }
                if (groupMode === 'overlay') {
                  // Overlaid: the largest group at the back, so smaller ones stay visible
                  const parts = model.groups.map(g => ({ g, c: b.byGroup[g] || 0 })).sort((p, q) => q.c - p.c);
                  return (
                    <g key={'b' + i}>
                      {parts.map(({ g, c }) => {
                        if (c <= 0) return null;
                        const y = yScale.toPx(c);
                        const h = base - y;
                        if (h <= 0) return null;
                        return <path key={g} d={barPath(x, y, barW, h, MARKS.barRadius)} fill={colorOf(g)} fillOpacity={0.55} />;
                      })}
                    </g>
                  );
                }
                // Stacked: the order of the groups is fixed
                let acc = 0;
                let drawnBelow = false;
                return (
                  <g key={'b' + i}>
                    {model.groups.map((g, gi) => {
                      const c = b.byGroup[g] || 0;
                      if (c <= 0) return null;
                      const yTop = yScale.toPx(acc + c);
                      const yBottom = yScale.toPx(acc);
                      acc += c;
                      // A 2px gap between touching segments - not a border
                      const h = yBottom - yTop - (drawnBelow ? MARKS.surfaceGap : 0);
                      drawnBelow = true;
                      if (h <= 0) return null;
                      const isTop = model.groups.slice(gi + 1).every(g2 => (b.byGroup[g2] || 0) === 0);
                      return <path key={g} d={isTop ? barPath(x, yTop, barW, h, MARKS.barRadius) : barPath(x, yTop, barW, h, 0)} fill={colorOf(g)} />;
                    })}
                  </g>
                );
              })}

              {/* Bin axis */}
              {xTicks.map(v => {
                const x = xToPx(v);
                if (x < margin.left - 1 || x > margin.left + plotW + 1) return null;
                return (
                  <text
                    key={'x' + v}
                    x={x}
                    y={margin.top + plotH + 16}
                    textAnchor="middle"
                    fontSize={MARKS.axisFontSize}
                    fill={theme.ink.secondary}
                    style={tabularNums as any}
                  >
                    {axisTick(v)}
                  </text>
                );
              })}

              {/* Reference lines: sparse direct labels, ink grey, never a series colour */}
              {showMarkers &&
                [
                  { key: 'mean', label: t('widget.mean', { defaultValue: 'Mean' }), value: model.mean, dy: 0 },
                  { key: 'median', label: 'Median', value: model.median, dy: 12 }
                ].map(m => {
                  const x = xToPx(m.value);
                  if (!Number.isFinite(x) || x < margin.left || x > margin.left + plotW) return null;
                  const anchor = x > margin.left + plotW * 0.75 ? 'end' : 'start';
                  return (
                    <g key={m.key}>
                      <line x1={x} x2={x} y1={margin.top} y2={margin.top + plotH} stroke={theme.ink.muted} strokeWidth={1} />
                      <text
                        x={anchor === 'end' ? x - 4 : x + 4}
                        y={margin.top + 8 + m.dy}
                        textAnchor={anchor}
                        fontSize={MARKS.labelFontSize}
                        fill={theme.ink.muted}
                      >
                        {m.label}
                      </text>
                    </g>
                  );
                })}
            </svg>
          )}

          {hoverBin && (
            <div
              style={{
                ...tooltipStyle(theme),
                position: 'absolute',
                left: Math.min(margin.left + (hover as number) * band + band, Math.max(0, size.w - 210)),
                top: margin.top,
                pointerEvents: 'none',
                whiteSpace: 'nowrap'
              }}
            >
              <div style={{ color: theme.ink.secondary, marginBottom: 3 }}>
                {fieldLabel(valueField, t) + ': ' + axisTick(hoverBin.lo) + ' – ' + axisTick(hoverBin.hi)}
              </div>
              <div style={tabularNums}>{t('widget.countColon', { defaultValue: 'Count: {{value}}', value: formatNumber(hoverBin.total) })}</div>
              <div style={{ ...tabularNums, color: theme.ink.secondary }}>
                {t('widget.shareColon', {
                  defaultValue: 'Share: {{value}}',
                  value: formatPercent(model.n > 0 ? hoverBin.total / model.n : 0, 1)
                })}
              </div>
              {groupField &&
                model.groups.map(g => (
                  <div key={g} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 'var(--apb-radius-sm)', background: colorOf(g) }} />
                    <span style={{ color: theme.ink.secondary }}>{groupLabel(g)}</span>
                    <span style={tabularNums}>{formatNumber(hoverBin.byGroup[g] || 0)}</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </ChartFrame>
    </div>
  );
};

/**
 * Observe the container size - the height includes the axis labels. The node reaches the state via a
 * callback ref: in the empty and error states ChartFrame renders no children, so the measuring container
 * only comes into existence later.
 */

export default HistogramComponent;
