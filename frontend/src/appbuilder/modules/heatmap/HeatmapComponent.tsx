import { usePlotMinHeight } from '../vizkit/plotHeight';
import { charsThatFit, shortenLabel } from '../vizkit/labelFit';
import { useChartBoxSize } from '../vizkit/useChartBoxSize';
import { useDatasetWidgetRows } from '../vizkit/useDatasetWidgetRows';
import { SAMPLE_DATA } from './heatmapSampleData';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import {
  ChartFrame,
  tooltipStyle,
  useVizTheme,
  MARKS,
  sequentialStep,
  divergingStep,
  inkOnFill,
  axisTick,
  formatNumber,
  toNumber,
  tabularNums
} from '../../viz';
import type { TableColumn } from '../../viz';
import { noteSortKey, orderCategories } from './categoryOrder';
import { fieldLabel } from '../../utils/fieldLabels';
import { showSummary } from '../widgetSummary';
import { axisTickBySpec, formatBySpec, parseFormatSpec } from '../../viz/seriesFormat';

/**
 * Grid (heatmap) from two category axes and one aggregated value. Its own SVG: recharts knows no cell grid
 * with text inside the cell, and the cell size has to carry the decision "label fits / does not fit".
 */

const SCALE_STEPS = 13;
/** Separator for the cell key - must not occur in category names. */
const SEP = '\u0000';

interface Cell {
  x: string;
  y: string;
  value: number | null;
  count: number;
}

export const HeatmapComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme(component.properties?.palette);
  const props = component.properties || {};
  // valueFormat: a series format text (decimal:1, percent:0, currency:GBP:0) for cell labels, scale and tooltip
  const valueSpec = useMemo(() => parseFormatSpec(props.valueFormat), [props.valueFormat]);
  const plotMinHeight = usePlotMinHeight(component);

  const agg = (props.agg || 'sum') as 'sum' | 'avg' | 'count' | 'min' | 'max';
  const diverging = props.diverging === 'true';
  const maxCells = Math.max(1, parseInt(props.maxCells || '2500', 10) || 2500);
  const xOrderMode: string = props.xOrder || 'auto';
  const yOrderMode: string = props.yOrder || 'auto';
  const xSortField = props.xSortField || '';
  const ySortField = props.ySortField || '';

  const { rows, loading, error } = useDatasetWidgetRows(component, editMode, SAMPLE_DATA, 20000, 'rowLimit');
  const xField = props.xField || 'time_window';
  const yField = props.yField || 'day';
  const valueField = props.valueField || 'amount';

  // ---------------------------------------------------------------- Aggregation
  const model = useMemo(() => {
    const xOrder: string[] = [];
    const yOrder: string[] = [];
    const xSeen = new Set<string>();
    const ySeen = new Set<string>();
    // Multiple hits on the same cell are combined
    const acc = new Map<string, { sum: number; count: number; min: number; max: number; valued: number }>();
    // Count the axis weights for the truncation in the same pass, so that the
    // cross product does not have to be scanned later.
    const xWeight = new Map<string, number>();
    const yWeight = new Map<string, number>();
    // Optional sort keys of the categories (smallest value of the sort column per category)
    const xKeys = new Map<string, number>();
    const yKeys = new Map<string, number>();

    rows.forEach(r => {
      if (!r) return;
      const xv = String(r[xField] ?? '-');
      const yv = String(r[yField] ?? '-');
      if (!xSeen.has(xv)) {
        xSeen.add(xv);
        xOrder.push(xv);
      }
      if (!ySeen.has(yv)) {
        ySeen.add(yv);
        yOrder.push(yv);
      }
      if (xSortField) noteSortKey(xKeys, xv, r[xSortField]);
      if (ySortField) noteSortKey(yKeys, yv, r[ySortField]);
      const key = xv + SEP + yv;
      let bucket = acc.get(key);
      if (!bucket) {
        bucket = { sum: 0, count: 0, min: Infinity, max: -Infinity, valued: 0 };
        acc.set(key, bucket);
      }
      bucket.count += 1;
      const v = agg === 'count' ? null : toNumber(r[valueField]);
      if (v !== null) {
        bucket.sum += v;
        bucket.min = Math.min(bucket.min, v);
        bucket.max = Math.max(bucket.max, v);
        bucket.valued += 1;
      }
      const w = agg === 'count' || v === null ? 1 : Math.abs(v);
      xWeight.set(xv, (xWeight.get(xv) || 0) + w);
      yWeight.set(yv, (yWeight.get(yv) || 0) + w);
    });

    // Sort key first, then the axis mode (auto: numeric / leading number ascending, otherwise the query's order)
    let xCats = orderCategories(xOrder, xOrderMode, xKeys);
    let yCats = orderCategories(yOrder, yOrderMode, yKeys);

    const valueOf = (key: string): number | null => {
      const b = acc.get(key);
      if (!b) return null;
      if (agg === 'count') return b.count;
      if (b.valued === 0) return null;
      if (agg === 'sum') return b.sum;
      if (agg === 'avg') return b.sum / b.valued;
      if (agg === 'min') return b.min;
      return b.max;
    };

    // Truncation: keep the categories with the largest total contribution,
    // then restore the original order (the axis stays readable).
    let truncated: { xKept: number; xAll: number; yKept: number; yAll: number } | null = null;
    if (xCats.length * yCats.length > maxCells) {
      const ratio = Math.sqrt(maxCells / (xCats.length * yCats.length));
      const keepX = Math.max(1, Math.floor(xCats.length * ratio));
      const keepY = Math.max(1, Math.floor(yCats.length * ratio));
      const byWeight = (m: Map<string, number>) => (a: string, b: string) => (m.get(b) || 0) - (m.get(a) || 0);
      const topX = new Set([...xCats].sort(byWeight(xWeight)).slice(0, keepX));
      const topY = new Set([...yCats].sort(byWeight(yWeight)).slice(0, keepY));
      truncated = { xKept: keepX, xAll: xCats.length, yKept: keepY, yAll: yCats.length };
      xCats = xCats.filter(c => topX.has(c));
      yCats = yCats.filter(c => topY.has(c));
    }

    const cells: Cell[] = [];
    yCats.forEach(yv => {
      xCats.forEach(xv => {
        const key = xv + SEP + yv;
        const b = acc.get(key);
        cells.push({ x: xv, y: yv, value: valueOf(key), count: b ? b.count : 0 });
      });
    });

    const values = cells.map(c => c.value).filter((v): v is number => v !== null);
    let lo = 0,
      hi = 0,
      mean = 0,
      maxDev = 0;
    if (values.length > 0) {
      lo = Infinity;
      hi = -Infinity;
      let sum = 0;
      values.forEach(v => {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
        sum += v;
      });
      mean = sum / values.length;
      values.forEach(v => {
        const d = Math.abs(v - mean);
        if (d > maxDev) maxDev = d;
      });
    }

    return { xCats, yCats, cells, lo, hi, mean, maxDev, truncated };
  }, [rows, xField, yField, valueField, agg, maxCells, xOrderMode, yOrderMode, xSortField, ySortField]);

  /**
   * Colour of a cell. With exclusively positive values the sequential ramp is
   * anchored at zero, so that "light" really does mean "near zero".
   */
  const fillOf = useCallback(
    (value: number | null): string => {
      if (value === null) return theme.plane;
      if (diverging) {
        return divergingStep(theme, model.maxDev === 0 ? 0 : (value - model.mean) / model.maxDev);
      }
      const base = model.lo >= 0 ? 0 : model.lo;
      const span = model.hi - base;
      return sequentialStep(theme, span === 0 ? 0.5 : (value - base) / span);
    },
    [theme, diverging, model.lo, model.hi, model.mean, model.maxDev]
  );

  // ---------------------------------------------------------------- Geometry
  const { ref: boxRef, size } = useChartBoxSize();

  const layout = useMemo(() => {
    const fs = MARKS.axisFontSize;
    const charW = fs * 0.6;
    const yLabelW = Math.min(140, Math.max(28, ...model.yCats.map(c => c.length * charW + 12)));
    const xLabelW = Math.max(0, ...model.xCats.map(c => c.length * charW));
    const scaleH = 26; // colour scale legend above the grid
    const left = yLabelW;
    const right = 8;
    const availW = Math.max(0, size.w - left - right);
    const cellW = model.xCats.length > 0 ? availW / model.xCats.length : 0;
    // Never let axis labels overlap: rotate first, then thin them out
    const rotate = cellW > 0 && cellW < xLabelW + 6;
    const bottom = rotate ? Math.min(72, xLabelW * 0.72 + 14) : 22;
    const availH = Math.max(0, size.h - scaleH - bottom);
    const cellH = model.yCats.length > 0 ? availH / model.yCats.length : 0;
    const xStride = cellW > 0 ? Math.max(1, Math.ceil((rotate ? 13 : xLabelW + 8) / cellW)) : 1;
    const yStride = cellH > 0 ? Math.max(1, Math.ceil((fs + 3) / cellH)) : 1;
    // Character budget: rotated labels would otherwise run below the bottom edge
    const yMaxChars = Math.max(3, charsThatFit(left - 12, charW));
    const xMaxChars = rotate ? Math.max(3, charsThatFit((bottom - 14) / 0.707, charW)) : Math.max(3, charsThatFit(cellW - 4, charW));
    return { left, right, top: scaleH, bottom, cellW, cellH, rotate, xStride, yStride, yMaxChars, xMaxChars, gridH: availH, gridW: availW };
  }, [size, model.xCats, model.yCats]);

  // ------------------------------------------------------------------ Tooltip
  const [hover, setHover] = useState<{ cell: Cell; px: number; py: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const onMove = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      const el = svgRef.current;
      if (!el || layout.cellW <= 0 || layout.cellH <= 0) return;
      const rect = el.getBoundingClientRect();
      const mx = event.clientX - rect.left - layout.left;
      const my = event.clientY - rect.top - layout.top;
      // Every pixel in the grid belongs to a cell - no pixel hunting
      const ix = Math.floor(mx / layout.cellW);
      const iy = Math.floor(my / layout.cellH);
      if (ix < 0 || iy < 0 || ix >= model.xCats.length || iy >= model.yCats.length) {
        setHover(null);
        return;
      }
      const cell = model.cells[iy * model.xCats.length + ix];
      if (!cell) {
        setHover(null);
        return;
      }
      setHover({
        cell,
        px: layout.left + ix * layout.cellW + layout.cellW / 2,
        py: layout.top + iy * layout.cellH
      });
    },
    [layout, model.cells, model.xCats.length, model.yCats.length]
  );

  // ---------------------------------------------------------------- Frame details
  const aggLabel = {
    sum: t('widget.sum', { defaultValue: 'Sum' }),
    avg: t('widget.mean', { defaultValue: 'Mean' }),
    count: t('widget.count', { defaultValue: 'Count' }),
    min: t('widget.min', { defaultValue: 'Minimum' }),
    max: t('widget.max', { defaultValue: 'Maximum' })
  }[agg];
  const subtitle = [
    `${fieldLabel(yField, t)} × ${fieldLabel(xField, t)}`,
    `${aggLabel}${agg === 'count' ? '' : ' ' + fieldLabel(valueField, t)}`,
    t('widget.heatmap.cellCount', {
      defaultValue: '{{n}} cells',
      n: formatNumber(model.xCats.length * model.yCats.length)
    }),
    diverging ? t('widget.heatmap.diverging', { defaultValue: 'diverging around {{value}}', value: axisTick(model.mean) }) : null
  ]
    .filter(Boolean)
    .join(' · ');

  const notes: string[] = [];
  if (model.truncated) {
    notes.push(
      t('widget.heatmap.truncated', {
        defaultValue:
          'Truncated to {{cells}} cells: {{xKept}} of {{xAll}} {{xField}} categories and {{yKept}} of {{yAll}} {{yField}} categories drawn (by total contribution).',
        cells: formatNumber(maxCells),
        xKept: model.truncated.xKept,
        xAll: model.truncated.xAll,
        xField,
        yKept: model.truncated.yKept,
        yAll: model.truncated.yAll,
        yField
      })
    );
  }
  if (model.xCats.some(c => c.length > layout.xMaxChars) || model.yCats.some(c => c.length > layout.yMaxChars)) {
    notes.push(
      t('widget.axisLabelsShortened', {
        defaultValue: 'Axis labels shortened (…); the full names are in the table.'
      })
    );
  }
  if (layout.xStride > 1 || layout.yStride > 1) {
    const thinned = [
      layout.xStride > 1 ? t('widget.heatmap.everyColumn', { defaultValue: 'every {{n}}. column', n: layout.xStride }) : '',
      layout.yStride > 1 ? t('widget.heatmap.everyRow', { defaultValue: 'every {{n}}. row', n: layout.yStride }) : ''
    ]
      .filter(Boolean)
      .join(', ');
    notes.push(
      t('widget.axisLabelsThinned', {
        defaultValue: 'Axis labels thinned out ({{which}}); all values are in the table.',
        which: thinned
      })
    );
  }

  const tableColumns: TableColumn[] = [
    { key: 'y', label: fieldLabel(yField, t), align: 'left' },
    { key: 'x', label: fieldLabel(xField, t), align: 'left' },
    { key: 'value', label: aggLabel, align: 'right' },
    { key: 'count', label: t('widget.count', { defaultValue: 'Count' }), align: 'right' }
  ];
  const tableRows = useMemo(() => model.cells.map(c => ({ x: c.x, y: c.y, value: c.value, count: c.count })), [model.cells]);

  const scaleSwatches = useMemo(() => {
    return Array.from({ length: SCALE_STEPS }, (_v, i) => {
      const t01 = i / (SCALE_STEPS - 1);
      return diverging ? divergingStep(theme, t01 * 2 - 1) : sequentialStep(theme, t01);
    });
  }, [theme, diverging]);

  const scaleLo = diverging ? model.mean - model.maxDev : model.lo >= 0 ? 0 : model.lo;
  const scaleHi = diverging ? model.mean + model.maxDev : model.hi;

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
        title={resolveI18n(component.content, t) || t('widget.heatmap.title', { defaultValue: 'Grid' })}
        showSummary={showSummary(component.properties)}
        summary={subtitle}
        loading={loading}
        error={error}
        empty={model.cells.length === 0 && !loading}
        emptyText={t('widget.heatmap.noCells', { defaultValue: 'No cells' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100%', minHeight: plotMinHeight }}>
          {size.w > 0 && size.h > 0 && layout.cellW > 0 && layout.cellH > 0 && (
            <svg ref={svgRef} width={size.w} height={size.h} onMouseMove={onMove} onMouseLeave={() => setHover(null)} style={{ display: 'block' }}>
              {/* Colour scale legend: required for a continuous scale */}
              <g>
                <text x={layout.left} y={13} fontSize={MARKS.axisFontSize} fill={theme.ink.secondary} style={tabularNums as any}>
                  {axisTickBySpec(scaleLo, valueSpec)}
                </text>
                {scaleSwatches.map((c, i) => (
                  <rect key={i} x={layout.left + 42 + i * 11} y={4} width={11} height={9} fill={c} />
                ))}
                <text x={layout.left + 42 + SCALE_STEPS * 11 + 6} y={13} fontSize={MARKS.axisFontSize} fill={theme.ink.secondary} style={tabularNums as any}>
                  {axisTickBySpec(scaleHi, valueSpec)}
                </text>
              </g>

              {/* Cells: a 2px gap instead of a border */}
              {model.cells.map((cell, i) => {
                const ix = i % model.xCats.length;
                const iy = Math.floor(i / model.xCats.length);
                const x = layout.left + ix * layout.cellW;
                const y = layout.top + iy * layout.cellH;
                const w = Math.max(1, layout.cellW - MARKS.surfaceGap);
                const h = Math.max(1, layout.cellH - MARKS.surfaceGap);
                const fill = fillOf(cell.value);
                const label = cell.value === null ? '' : formatBySpec(cell.value, valueSpec, () => axisTick(cell.value));
                // Label only when it fits, otherwise the tooltip takes over
                const fits = label !== '' && h >= 15 && label.length * MARKS.labelFontSize * 0.6 + 8 <= w;
                const isHover = hover && hover.cell === cell;
                return (
                  <g key={i}>
                    <rect x={x} y={y} width={w} height={h} fill={fill} />
                    {fits && (
                      <text
                        x={x + w / 2}
                        y={y + h / 2 + 4}
                        textAnchor="middle"
                        fontSize={MARKS.labelFontSize}
                        fill={inkOnFill(fill)}
                        style={tabularNums as any}
                      >
                        {label}
                      </text>
                    )}
                    {isHover && <rect x={x} y={y} width={w} height={h} fill="none" stroke={theme.ink.primary} strokeWidth={1} />}
                  </g>
                );
              })}

              {/* Axis labels */}
              {model.yCats.map((cat, iy) =>
                iy % layout.yStride === 0 ? (
                  <text
                    key={`y-${cat}`}
                    x={layout.left - 8}
                    y={layout.top + iy * layout.cellH + layout.cellH / 2 + 4}
                    textAnchor="end"
                    fontSize={MARKS.axisFontSize}
                    fill={theme.ink.secondary}
                  >
                    {shortenLabel(cat, layout.yMaxChars)}
                  </text>
                ) : null
              )}
              {model.xCats.map((cat, ix) => {
                if (ix % layout.xStride !== 0) return null;
                const cx = layout.left + ix * layout.cellW + layout.cellW / 2;
                const cy = layout.top + layout.gridH + 12;
                return layout.rotate ? (
                  <text
                    key={`x-${cat}`}
                    x={cx}
                    y={cy}
                    transform={`rotate(-45 ${cx} ${cy})`}
                    textAnchor="end"
                    fontSize={MARKS.axisFontSize}
                    fill={theme.ink.secondary}
                  >
                    {shortenLabel(cat, layout.xMaxChars)}
                  </text>
                ) : (
                  <text key={`x-${cat}`} x={cx} y={cy} textAnchor="middle" fontSize={MARKS.axisFontSize} fill={theme.ink.secondary}>
                    {shortenLabel(cat, layout.xMaxChars)}
                  </text>
                );
              })}
            </svg>
          )}

          {hover && (
            <div
              style={{
                ...tooltipStyle(theme),
                position: 'absolute',
                left: Math.min(Math.max(0, hover.px + 10), Math.max(0, size.w - 200)),
                top: Math.max(0, Math.min(hover.py + 10, size.h - 84)),
                pointerEvents: 'none',
                whiteSpace: 'nowrap'
              }}
            >
              <div style={{ color: theme.ink.secondary, marginBottom: 3 }}>
                {fieldLabel(yField, t)}: {hover.cell.y} · {fieldLabel(xField, t)}: {hover.cell.x}
              </div>
              <div style={tabularNums}>
                {aggLabel}: {hover.cell.value === null ? '-' : formatBySpec(hover.cell.value, valueSpec, () => formatNumber(hover.cell!.value, Number.isInteger(hover.cell!.value) ? 0 : 2))}
              </div>
              <div style={{ ...tabularNums, color: theme.ink.secondary }}>
                {t('widget.countColon', { defaultValue: 'Count: {{value}}', value: formatNumber(hover.cell.count) })}
              </div>
            </div>
          )}
        </div>
      </ChartFrame>
    </div>
  );
};

export default HeatmapComponent;
