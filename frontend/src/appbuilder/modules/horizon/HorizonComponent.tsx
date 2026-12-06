import React, { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';
import { useVizTheme, MARKS } from '../../viz';
import type { LegendEntry, TableColumn } from '../../viz';
import { formatDateTime } from '../../viz/format';
import { resolveI18n } from '../../utils/textResolve';
import { fieldLabel } from '../../utils/fieldLabels';
import {
  HoverTip,
  VizCard,
  byRole,
  emitPoint,
  fieldOr,
  formatOf,
  intProp,
  labelOf,
  listOf,
  useBoxSize,
  useCrossHighlight,
  useWidgetRows,
  valueText,
  vizOptions
} from '../vizkit';
import { timeAxisLabels, timeAxisUnit } from '../statetimeline/timeAxis';
import { timeTicks } from '../gantt/ganttModel';
import { buildHorizon, layerPath, meanOf, rowLabelMetrics } from './horizonModel';
import type { HSeries } from './horizonModel';
import { showSummary } from '../widgetSummary';

/**
 * Horizon chart: many series (tenants, regions, products) as compact bands of one row each - the dense form
 * for a wall screen. Each band folds its values into 2-4 layers; the darker the layer, the further from the
 * baseline.
 */
const SAMPLE = ['Tenant A', 'Tenant B', 'Tenant C', 'Tenant D', 'Tenant E', 'Tenant F', 'Tenant G', 'Tenant H'].flatMap((tenant, k) =>
  Array.from({ length: 96 }, (_, i) => ({
    tenant,
    hour: new Date(Date.UTC(2026, 10, 1, i)).toISOString().slice(0, 19),
    orders: Math.round(40 + 25 * Math.sin(i / 6 + k) + (k === 3 && i > 70 && i < 80 ? 70 : 0) - (k === 6 && i > 30 && i < 40 ? 45 : 0) + ((i * (k + 3)) % 9))
  }))
);

const AXIS_H = 20;

export const HorizonComponent: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const props = component.properties || {};
  const opts = vizOptions(props);
  const data = useWidgetRows(component, editMode, SAMPLE);
  const cols = data.columns;
  const timeField = fieldOr(props.timeField, cols, 'x', 0, data.sample ? 'hour' : '');
  const seriesField = fieldOr(props.seriesField, cols, 'group', 0, data.sample ? 'tenant' : '');
  const configured = listOf(props.valueFields);
  const valueFields = configured.length
    ? configured
    : seriesField
      ? [fieldOr('', cols, 'metric', 0, data.sample ? 'orders' : '')].filter(Boolean)
      : byRole(cols, 'metric').map(c => c.name);
  const bands = intProp(props.bands, 3, 1, 4);
  const baseline = props.baseline === 'mean' ? 'mean' : 'zero';
  const sharedScale = props.scale !== 'row';
  const rowHProp = intProp(props.rowHeight, 28, 12, 80);
  const maxSeries = intProp(props.maxSeries, 40, 1, 200);
  const format = formatOf(cols, valueFields[0] || '', props.valueFormat);

  const model = useMemo(() => buildHorizon(data.rows, timeField, seriesField, valueFields), [data.rows, timeField, seriesField, valueFields.join(',')]);
  const sorted = useMemo(() => {
    const s = [...model.series];
    if (props.sort === 'name') s.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
    if (props.sort === 'max') s.sort((a, b) => b.max - a.max);
    if (props.sort === 'last') s.sort((a, b) => (b.last ?? -Infinity) - (a.last ?? -Infinity));
    return s;
  }, [model, props.sort]);
  const shown = sorted.slice(0, maxSeries);
  const bases = new Map(shown.map(s => [s.key, baseline === 'mean' ? meanOf(s.values) : 0]));
  const dev = (s: HSeries) => Math.max(0, ...s.values.map(v => (v === null ? 0 : Math.abs(v - (bases.get(s.key) || 0)))));
  const sharedMax = Math.max(0, ...shown.map(dev));

  const { ref, size } = useBoxSize();
  const [hover, setHover] = useState<{ i: number; row: number; x: number; y: number } | null>(null);
  const rowH = Math.max(12, Math.min(rowHProp, shown.length ? Math.floor((size.h - AXIS_H) / shown.length) : rowHProp));
  const plotW = Math.max(20, size.w - 2);
  const t0 = model.times[0] ?? 0;
  const t1 = model.times[model.times.length - 1] ?? 1;
  const xOf = (ms: number) => (t1 === t0 ? plotW / 2 : ((ms - t0) / (t1 - t0)) * plotW);
  const xs = model.times.map(xOf);
  const svgH = shown.length * rowH + AXIS_H;
  const clipId = `apb-horizon-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const ticks = timeTicks(t0, t1, Math.max(2, Math.floor(plotW / 100)));
  const tickLabels = timeAxisLabels(ticks, timeAxisUnit(t1 - t0, ticks));

  const pick = (arr: string[], k: number, n: number) => arr[Math.min(arr.length - 1, Math.round(((k + 1) / n) * (arr.length - 1)))];
  const posColor = (k: number) => pick(theme.diverging.positive, k, bands);
  const negColor = (k: number) => pick([...theme.diverging.negative].reverse(), k, bands);

  const nearest = (px: number) => {
    let best = 0;
    xs.forEach((x, i) => {
      if (Math.abs(x - px) < Math.abs(xs[best] - px)) best = i;
    });
    return best;
  };
  // cross-filter set by this chart: other series muted, the chosen time marked (a line, a span for a bucket of points)
  const highlight = useCrossHighlight(component.id, props);
  const groupOf = (s: HSeries) => (seriesField ? { [seriesField]: s.raw === null || s.raw === undefined ? '' : String(s.raw) } : {});
  const rowOpacity = (s: HSeries): number | undefined => (highlight.active ? highlight.opacity(undefined, groupOf(s)) : undefined);
  const chosenAt = highlight.xFiltered ? model.rawTimes.map((raw, i) => (highlight.isChosen(raw, null) ? i : -1)).filter(i => i >= 0) : [];

  const onClick = (row: number, i: number) => {
    const s = shown[row];
    if (!s) return;
    emitPoint(opts, {
      componentId: component.id,
      pageId,
      queryName: props.queryName,
      chartType: 'horizon',
      x: model.rawTimes[i],
      groups: seriesField ? { [seriesField]: s.raw === null || s.raw === undefined ? '' : String(s.raw) } : {},
      value: s.values[i],
      series: { key: seriesField ? valueFields[0] || '' : s.key, label: s.label },
      row: { [timeField]: model.rawTimes[i], ...(seriesField ? { [seriesField]: s.raw, [valueFields[0]]: s.values[i] } : { [s.key]: s.values[i] }) }
    });
  };

  const labelOfSeries = (s: HSeries) => (seriesField ? s.label : labelOf(cols, s.key) || fieldLabel(s.key, t));
  const legend: LegendEntry[] = [
    {
      label:
        baseline === 'mean'
          ? t('widget.horizon.aboveMean', { defaultValue: 'above the usual (mean)' })
          : t('widget.horizon.above', { defaultValue: 'positive' }),
      color: posColor(bands - 1)
    },
    {
      label:
        baseline === 'mean'
          ? t('widget.horizon.belowMean', { defaultValue: 'below the usual (mean)' })
          : t('widget.horizon.below', { defaultValue: 'negative' }),
      color: negColor(bands - 1)
    }
  ];
  const tableColumns: TableColumn[] = [
    {
      key: 'series',
      label: seriesField ? labelOf(cols, seriesField) || fieldLabel(seriesField, t) : t('widget.timeSeriesTable.metric', { defaultValue: 'Metric' }),
      align: 'left'
    },
    { key: 'last', label: t('widget.horizon.last', { defaultValue: 'Last' }) },
    { key: 'min', label: t('widget.horizon.min', { defaultValue: 'Min' }) },
    { key: 'max', label: t('widget.horizon.max', { defaultValue: 'Max' }) },
    { key: 'mean', label: t('widget.horizon.mean', { defaultValue: 'Mean' }) }
  ];
  const stats = sorted.map(s => {
    const f = s.values.filter((v): v is number => v !== null);
    return {
      series: labelOfSeries(s),
      last: s.last,
      min: f.length ? Math.min(...f) : null,
      max: f.length ? Math.max(...f) : null,
      mean: f.length ? meanOf(f) : null
    };
  });
  const tableRows = stats.map(r => ({
    series: r.series,
    last: valueText(r.last, format),
    min: valueText(r.min, format),
    max: valueText(r.max, format),
    mean: valueText(r.mean, format)
  }));
  const notes: string[] = [];
  if (sorted.length > shown.length)
    notes.push(
      t('widget.horizon.cut', { defaultValue: '{{n}} more series are not drawn (at most {{max}}).', n: sorted.length - shown.length, max: maxSeries })
    );
  if (model.skipped > 0) notes.push(t('widget.calendar.skipped', { defaultValue: '{{n}} rows without a readable date were skipped.', n: model.skipped }));
  const clickable = !!opts.pointClick;
  const hs = hover ? shown[hover.row] : undefined;

  return (
    <VizCard
      theme={theme}
      title={resolveI18n(component.content, t) || t('widget.horizon.title', { defaultValue: 'Horizon' })}
      showSummary={showSummary(component.properties)}
      summary={[
        t('widget.horizon.series', { defaultValue: '{{n}} series', n: model.series.length }),
        t('widget.horizon.layers', {
          defaultValue: '{{n}} layers of {{step}}',
          n: bands,
          step: sharedScale ? valueText(sharedMax / bands, format) : t('widget.horizon.perRow', { defaultValue: 'per row' })
        })
      ].join(' · ')}
      legend={legend}
      loading={data.loading}
      error={data.error}
      empty={shown.length === 0 && !data.loading}
      emptyText={
        !timeField
          ? t('widget.timeSeriesTable.noTimeField', { defaultValue: 'No time column (timeField) configured' })
          : resolveI18n(props.emptyText, t) || undefined
      }
      tableColumns={tableColumns}
      tableRows={tableRows}
      exportRows={stats}
      notes={notes}
      exportMenu={opts.exportMenu}
    >
      <div ref={ref} style={{ position: 'relative', width: '100%', height: '100%', overflowY: 'auto' }} onMouseLeave={() => setHover(null)}>
        {size.w > 0 && shown.length > 0 && model.times.length > 0 && (
          <svg
            data-export="chart"
            width={size.w}
            height={svgH}
            role="img"
            style={{ display: 'block', fontFamily: MARKS.fontFamily, cursor: clickable ? 'pointer' : 'default' }}
            aria-label={t('widget.horizon.aria', { defaultValue: 'Horizon chart of {{n}} series', n: shown.length })}
            onMouseMove={e => {
              const box = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
              const px = e.clientX - box.left;
              const py = e.clientY - box.top;
              const row = Math.floor(py / rowH);
              if (row < 0 || row >= shown.length) {
                setHover(null);
                return;
              }
              setHover({ i: nearest(px), row, x: px, y: py });
            }}
            onClick={() => {
              if (hover) onClick(hover.row, hover.i);
            }}
          >
            {shown.map((s, r) => {
              const base = bases.get(s.key) || 0;
              const step = (sharedScale ? sharedMax : dev(s)) / bands;
              const y = r * rowH;
              const label = labelOfSeries(s);
              const name = rowLabelMetrics(rowH, 12);
              const last = rowLabelMetrics(rowH, 11);
              const clip = `${clipId}-${r}`;
              return (
                <g key={s.key} transform={`translate(0,${y})`} opacity={rowOpacity(s)}>
                  <clipPath id={clip}>
                    <rect x={0} y={0} width={plotW} height={rowH - 1} />
                  </clipPath>
                  <rect x={0} y={0} width={plotW} height={rowH - 1} fill={theme.plane} />
                  {Array.from({ length: bands }, (_, k) => (
                    <React.Fragment key={k}>
                      <path d={layerPath(xs, s.values, base, step, k, 1, rowH - 1)} fill={posColor(k)} />
                      <path d={layerPath(xs, s.values, base, step, k, -1, rowH - 1)} fill={negColor(k)} />
                    </React.Fragment>
                  ))}
                  <text
                    x={6}
                    y={name.y}
                    dominantBaseline="central"
                    fontSize={name.fontSize}
                    fontWeight={600}
                    fill={theme.ink.primary}
                    stroke={theme.surface}
                    strokeWidth={rowH < 20 ? 2 : 3}
                    paintOrder="stroke"
                    clipPath={`url(#${clip})`}
                  >
                    {label}
                  </text>
                  <text
                    x={plotW - 6}
                    y={last.y}
                    textAnchor="end"
                    dominantBaseline="central"
                    fontSize={last.fontSize}
                    fill={theme.ink.primary}
                    stroke={theme.surface}
                    strokeWidth={rowH < 20 ? 2 : 3}
                    paintOrder="stroke"
                    clipPath={`url(#${clip})`}
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {valueText(s.last, format)}
                  </text>
                </g>
              );
            })}
            {ticks.map((tk, i) =>
              tickLabels[i] ? (
                <text key={tk} x={Math.min(plotW - 40, Math.max(0, xOf(tk)))} y={shown.length * rowH + 13} fontSize={10} fill={theme.ink.muted}>
                  {tickLabels[i]}
                </text>
              ) : null
            )}
            {chosenAt.length > 0 && (
              <g pointerEvents="none" data-crossfilter-x="true">
                {chosenAt.length > 1 && (
                  <rect
                    x={xs[chosenAt[0]]}
                    y={0}
                    width={Math.max(1, xs[chosenAt[chosenAt.length - 1]] - xs[chosenAt[0]])}
                    height={shown.length * rowH}
                    fill={theme.ink.primary}
                    fillOpacity={0.08}
                  />
                )}
                {[chosenAt[0], chosenAt[chosenAt.length - 1]]
                  .filter((v, k, a) => a.indexOf(v) === k)
                  .map(i => (
                    <line key={i} x1={xs[i]} x2={xs[i]} y1={0} y2={shown.length * rowH} stroke={theme.ink.primary} strokeWidth={1.5} strokeDasharray="4 3" />
                  ))}
              </g>
            )}
            {hover && (
              <line x1={xs[hover.i]} x2={xs[hover.i]} y1={0} y2={shown.length * rowH} stroke={theme.ink.primary} strokeWidth={1} pointerEvents="none" />
            )}
          </svg>
        )}
        {hover && hs && (
          <HoverTip theme={theme} x={hover.x} y={hover.y} box={size}>
            <div style={{ color: theme.ink.secondary, marginBottom: 2 }}>{formatDateTime(model.times[hover.i])}</div>
            <div>
              <strong>{labelOfSeries(hs)}</strong>: {valueText(hs.values[hover.i], format)}
            </div>
            {baseline === 'mean' && (
              <div style={{ color: theme.ink.muted }}>
                {t('widget.horizon.meanIs', { defaultValue: 'Mean {{value}}', value: valueText(bases.get(hs.key), format) })}
              </div>
            )}
          </HoverTip>
        )}
      </div>
    </VizCard>
  );
};

export default HorizonComponent;
