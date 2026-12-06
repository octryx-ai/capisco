import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';
import { useVizTheme, MARKS, tabularNums } from '../../viz';
import type { TableColumn } from '../../viz';
import { resolveI18n } from '../../utils/textResolve';
import { fieldLabel } from '../../utils/fieldLabels';
import {
  HoverTip,
  VizCard,
  aggOf,
  emitPoint,
  fieldOr,
  formatOf,
  labelOf,
  sequentialScale,
  useBoxSize,
  useWidgetRows,
  valueText,
  vizOptions,
  intProp,
  keyOfDay,
  useCrossHighlight
} from '../vizkit';
import { buildCalendar, cellPos, monthBorder, monthStarts } from './calendarModel';
import { showSummary } from '../widgetSummary';

/**
 * Calendar heatmap: one value per day over months or a year - week columns, weekday rows (Monday on top),
 * month labels and month borders, a quantised single-hue scale with its legend inside the picture. Days
 * without a row stay empty (outlined), a 0 is a value and gets the lowest class.
 */

const SAMPLE = (() => {
  const out: Array<{ day: string; orders: number }> = [];
  const start = Date.UTC(2025, 10, 1);
  for (let i = 0; i < 365; i++) {
    const d = new Date(start + i * 86_400_000);
    const wd = d.getUTCDay();
    const wave = 14 + 8 * Math.sin(i / 29) + (wd === 5 || wd === 6 ? 9 : 0) + ((i * 37) % 11);
    const spike = i % 97 === 40 ? 38 : 0;
    out.push({ day: d.toISOString().slice(0, 10), orders: Math.round(wave + spike) });
  }
  return out;
})();

const LEFT = 30;
const TOP = 16;
const STRIP_GAP = 12;
const LEGEND_H = 26;

export const CalendarHeatmapComponent: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const { t, i18n } = useTranslation();
  const theme = useVizTheme(component.properties?.palette);
  const props = component.properties || {};
  const opts = vizOptions(props);
  const data = useWidgetRows(component, editMode, SAMPLE);
  const dateField = fieldOr(props.dateField, data.columns, 'x', 0, data.sample ? 'day' : '');
  const valueField = fieldOr(props.valueField, data.columns, 'metric', 0, data.sample ? 'orders' : '');
  const agg = aggOf(props.agg, 'sum');
  const format = formatOf(data.columns, valueField, props.valueFormat);
  const steps = intProp(props.colorSteps, 5, 3, 9);
  const lang = i18n?.resolvedLanguage || i18n?.language || 'en';

  const model = useMemo(() => buildCalendar(data.rows, dateField, valueField, agg), [data.rows, dateField, valueField, agg]);
  const scale = useMemo(() => sequentialScale(theme, model.values, steps), [theme, model.values, steps]);
  const { ref, size } = useBoxSize();
  const [hover, setHover] = useState<{ day: number; x: number; y: number } | null>(null);
  // cross-filter set by this calendar: the chosen days full, the rest muted
  const highlight = useCrossHighlight(component.id, props);

  const valueLabel = labelOf(data.columns, valueField) || fieldLabel(valueField, t);
  const monthName = useMemo(() => {
    const f = new Intl.DateTimeFormat(lang, { month: 'short', timeZone: 'UTC' });
    return (day: number) => f.format(new Date(day * 86_400_000));
  }, [lang]);
  const dayName = useMemo(() => {
    const f = new Intl.DateTimeFormat(lang, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    return (day: number) => f.format(new Date(day * 86_400_000));
  }, [lang]);
  const weekdayLabels = useMemo(() => {
    const f = new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'UTC' });
    // 2024-01-01 was a Monday
    return [0, 2, 4].map(i => ({ row: i, text: f.format(new Date(Date.UTC(2024, 0, 1 + i))) }));
  }, [lang]);

  // ---- layout: the largest square cell that fits every strip
  const strips = model.strips;
  const maxWeeks = Math.max(1, ...strips.map(s => s.weeks));
  const cell =
    strips.length === 0
      ? 0
      : Math.max(
          6,
          Math.min(26, Math.floor(Math.min((size.w - LEFT - 4) / maxWeeks, (size.h - LEGEND_H - strips.length * (TOP + STRIP_GAP)) / (7 * strips.length))))
        );
  const stripTop = (i: number) => i * (7 * cell + TOP + STRIP_GAP) + TOP;
  const svgH = strips.length ? stripTop(strips.length - 1) + 7 * cell + LEGEND_H + 4 : 0;
  const svgW = LEFT + maxWeeks * cell + 4;

  const onClick = (day: number) => {
    const c = model.cells.get(day);
    if (!c) return;
    emitPoint(opts, {
      componentId: component.id,
      pageId,
      queryName: props.queryName,
      chartType: 'calendarheatmap',
      x: c.raw,
      value: c.value,
      series: { key: valueField, label: valueLabel },
      row: { [dateField]: c.raw, [valueField]: c.value }
    });
  };

  const tableColumns: TableColumn[] = [
    { key: 'day', label: fieldLabel(dateField, t) || t('widget.calendar.day', { defaultValue: 'Day' }), align: 'left' },
    { key: 'value', label: valueLabel || t('widget.calendar.value', { defaultValue: 'Value' }) }
  ];
  const tableRows = useMemo(
    () => [...model.cells.values()].sort((a, b) => a.day - b.day).map(c => ({ day: c.key, value: c.value === null ? '' : valueText(c.value, format) })),
    [model.cells, format]
  );
  const exportRows = useMemo(() => [...model.cells.values()].sort((a, b) => a.day - b.day).map(c => ({ day: c.key, value: c.value })), [model.cells]);

  const notes: string[] = [];
  if (model.cutDays > 0)
    notes.push(t('widget.calendar.cut', { defaultValue: 'Only the most recent three years are drawn ({{n}} earlier days left out).', n: model.cutDays }));
  if (model.skipped > 0) notes.push(t('widget.calendar.skipped', { defaultValue: '{{n}} rows without a readable date were skipped.', n: model.skipped }));
  if (data.truncated) notes.push(t('widget.calendar.truncated', { defaultValue: 'The query was cut at its row limit - later days may be missing.' }));

  const subtitle =
    model.last >= model.first
      ? [
          `${keyOfDay(model.first)} – ${keyOfDay(model.last)}`,
          valueLabel,
          t('widget.totalOf', { defaultValue: 'Total {{value}}', value: valueText(model.total, format) })
        ]
          .filter(Boolean)
          .join(' · ')
      : undefined;
  const hovered = hover ? model.cells.get(hover.day) : undefined;
  const clickable = !!opts.pointClick;

  return (
    <VizCard
      theme={theme}
      title={resolveI18n(component.content, t) || t('widget.calendar.title', { defaultValue: 'Calendar' })}
      showSummary={showSummary(component.properties)}
      summary={subtitle}
      loading={data.loading}
      error={data.error}
      empty={model.cells.size === 0 && !data.loading}
      emptyText={
        !dateField ? t('widget.calendar.noDateField', { defaultValue: 'No date column (dateField) configured' }) : resolveI18n(props.emptyText, t) || undefined
      }
      tableColumns={tableColumns}
      tableRows={tableRows}
      exportRows={exportRows}
      notes={notes}
      exportMenu={opts.exportMenu}
    >
      <div ref={ref} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'auto' }} onMouseLeave={() => setHover(null)}>
        {cell > 0 && (
          <svg
            data-export="chart"
            width={svgW}
            height={svgH}
            role="img"
            style={{ display: 'block', fontFamily: MARKS.fontFamily }}
            aria-label={t('widget.calendar.aria', { defaultValue: 'Calendar heatmap of {{label}}', label: valueLabel })}
          >
            {strips.map((strip, si) => {
              const top = stripTop(si);
              return (
                <g key={strip.start} transform={`translate(${LEFT},${top})`}>
                  {strip.label && (
                    <text x={-LEFT} y={-5} fontSize={11} fontWeight={600} fill={theme.ink.secondary}>
                      {strip.label}
                    </text>
                  )}
                  {weekdayLabels.map(w => (
                    <text key={w.row} x={-6} y={w.row * cell + cell / 2} textAnchor="end" dominantBaseline="central" fontSize={10} fill={theme.ink.muted}>
                      {w.text}
                    </text>
                  ))}
                  {monthStarts(strip).map(d => {
                    const { col, row } = cellPos(strip, d);
                    const x = (row === 0 ? col : col + 1) * cell;
                    return x + 26 < maxWeeks * cell ? (
                      <text key={`m${d}`} x={x} y={-5} fontSize={10} fill={theme.ink.muted}>
                        {monthName(d)}
                      </text>
                    ) : null;
                  })}
                  {Array.from({ length: strip.lastDay - strip.firstDay + 1 }, (_, i) => strip.firstDay + i).map(day => {
                    const c = model.cells.get(day);
                    const { col, row } = cellPos(strip, day);
                    const fill = c && c.value !== null ? scale.color(c.value) : theme.plane;
                    return (
                      <rect
                        key={day}
                        x={col * cell + 1}
                        y={row * cell + 1}
                        width={cell - 2}
                        height={cell - 2}
                        rx={2}
                        fill={fill}
                        stroke={c ? 'none' : theme.grid}
                        strokeWidth={c ? 0 : 1}
                        opacity={c && highlight.active ? highlight.opacity(c.raw) : undefined}
                        style={{ cursor: clickable && c ? 'pointer' : 'default' }}
                        onMouseEnter={() => setHover({ day, x: LEFT + col * cell + cell, y: top + row * cell })}
                        onClick={() => onClick(day)}
                      />
                    );
                  })}
                  {monthStarts(strip)
                    .slice(1)
                    .map(d => (
                      <path
                        key={`b${d}`}
                        d={monthBorder(strip, d, cell)}
                        fill="none"
                        stroke={theme.ink.secondary}
                        strokeWidth={1.5}
                        opacity={0.8}
                        pointerEvents="none"
                      />
                    ))}
                  {hover &&
                    hovered &&
                    strip.firstDay <= hover.day &&
                    hover.day <= strip.lastDay &&
                    (() => {
                      const { col, row } = cellPos(strip, hover.day);
                      return (
                        <rect
                          x={col * cell + 0.5}
                          y={row * cell + 0.5}
                          width={cell - 1}
                          height={cell - 1}
                          rx={2}
                          fill="none"
                          stroke={theme.ink.primary}
                          strokeWidth={1.5}
                          pointerEvents="none"
                        />
                      );
                    })()}
                </g>
              );
            })}
            <g transform={`translate(${LEFT},${svgH - LEGEND_H + 6})`}>
              <text x={0} y={9} fontSize={10} fill={theme.ink.muted}>
                {t('widget.calendar.less', { defaultValue: 'Less' })}
              </text>
              {scale.swatches.map((s, i) => (
                <rect key={s + i} x={34 + i * 14} y={0} width={12} height={12} rx={2} fill={s}>
                  <title>{`${valueText(scale.edges[i], format)} – ${valueText(scale.edges[i + 1], format)}`}</title>
                </rect>
              ))}
              <text x={34 + scale.swatches.length * 14 + 4} y={9} fontSize={10} fill={theme.ink.muted}>
                {t('widget.calendar.more', { defaultValue: 'More' })}
              </text>
              <text x={34 + scale.swatches.length * 14 + 40} y={9} fontSize={10} fill={theme.ink.muted} style={tabularNums}>
                {`${valueText(scale.min, format)} – ${valueText(scale.max, format)}`}
              </text>
            </g>
          </svg>
        )}
        {hover && (
          <HoverTip theme={theme} x={hover.x} y={hover.y} box={size}>
            <div style={{ color: theme.ink.secondary, marginBottom: 2 }}>{dayName(hover.day)}</div>
            <div style={tabularNums}>
              <strong>
                {hovered && hovered.value !== null ? valueText(hovered.value, format) : t('widget.calendar.noValue', { defaultValue: 'no value' })}
              </strong>
              {valueLabel ? ` ${valueLabel}` : ''}
            </div>
            {hovered && agg !== 'count' && hovered.rows > 1 && (
              <div style={{ color: theme.ink.muted }}>{t('widget.calendar.rows', { defaultValue: '{{n}} rows', n: hovered.rows })}</div>
            )}
          </HoverTip>
        )}
      </div>
    </VizCard>
  );
};

export default CalendarHeatmapComponent;
