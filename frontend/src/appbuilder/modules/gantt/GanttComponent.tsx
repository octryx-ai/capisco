import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';
import { useVizTheme, MARKS, textWidth } from '../../viz';
import type { LegendEntry, TableColumn } from '../../viz';
import { formatDateTime } from '../../viz/format';
import { resolveI18n } from '../../utils/textResolve';
import { fieldLabel } from '../../utils/fieldLabels';
import { HoverTip, VizCard, emitPoint, fieldOr, intProp, labelOf, textMap, useBoxSize, useCrossHighlight, useWidgetRows, valueColor, vizOptions } from '../vizkit';
import { timeAxisLabels, timeAxisUnit } from '../statetimeline/timeAxis';
import { buildGantt, timeTicks } from './ganttModel';
import type { GanttBar } from './ganttModel';
import { showSummary } from '../widgetSummary';

/**
 * Gantt: start/end bars per row, rows grouped into lanes, a line for now. For deadlines and runs (ticket
 * deadlines per team, campaigns, batch jobs).
 */
const SAMPLE = (() => {
  const base = Date.UTC(2026, 10, 2, 8);
  const H = 3_600_000;
  return [
    ['Ticket 1001', 'Team North', 0, 30, 'open'],
    ['Ticket 1002', 'Team North', 6, 54, 'in review'],
    ['Ticket 1003', 'Team North', 20, null, 'open'],
    ['Ticket 4720', 'Team South', 2, 26, 'closed'],
    ['Ticket 4721', 'Team South', 28, 80, 'in review'],
    ['Ticket 4722', 'Team South', 50, 98, 'open'],
    ['Ticket 4730', 'Escalation', 12, 70, 'in review'],
    ['Ticket 4731', 'Escalation', 40, null, 'open']
  ].map(([ticketId, team, s, e, status]) => ({
    ticket_id: ticketId,
    team,
    status,
    opened_at: new Date(base + (s as number) * H).toISOString().slice(0, 19),
    deadline: e === null ? null : new Date(base + (e as number) * H).toISOString().slice(0, 19)
  }));
})();

const AXIS_H = 24;
const LANE_H = 22;
const ROW_H = 24;

const durationText = (ms: number): string => {
  const h = ms / 3_600_000;
  if (h < 1) return `${Math.round(ms / 60_000)} min`;
  if (h < 48) return `${Math.round(h * 10) / 10} h`;
  return `${Math.round((h / 24) * 10) / 10} d`;
};

export const GanttComponent: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const { t } = useTranslation();
  const theme = useVizTheme(component.properties?.palette);
  const props = component.properties || {};
  const opts = vizOptions(props);
  const data = useWidgetRows(component, editMode, SAMPLE);
  const cols = data.columns;
  const labelField = fieldOr(props.labelField, cols, 'x', 0, data.sample ? 'ticket_id' : '');
  const startField = fieldOr(props.startField, cols, 'metric', 0, data.sample ? 'opened_at' : '');
  const endField = fieldOr(props.endField, cols, 'metric', 1, data.sample ? 'deadline' : '');
  const laneField = fieldOr(props.laneField, cols, 'group', 0, data.sample ? 'team' : '');
  const colorField = String(props.colorField || '').trim() || (data.sample ? 'status' : '');
  const showToday = String(props.showToday ?? 'true') !== 'false';
  const maxRows = intProp(props.maxRows, 200, 1, 1000);
  const [now] = useState(() => Date.now());
  const effNow = data.sample ? Date.UTC(2026, 10, 4, 12) : now;

  const model = useMemo(
    () => buildGantt(data.rows, { labelField, startField, endField, laneField, colorField, now: effNow }),
    [data.rows, labelField, startField, endField, laneField, colorField, effNow]
  );
  const { ref, size } = useBoxSize();
  const [hover, setHover] = useState<{ bar: GanttBar; label: string; x: number; y: number } | null>(null);

  // flatten lanes into drawn lines, capped
  const lines: Array<{ kind: 'lane'; name: string } | { kind: 'row'; label: string; bars: GanttBar[] }> = [];
  let shownRows = 0;
  let allRows = 0;
  model.lanes.forEach(l => {
    allRows += l.rows.length;
    if (shownRows >= maxRows) return;
    if (laneField) lines.push({ kind: 'lane', name: l.name });
    l.rows.forEach(r => {
      if (shownRows < maxRows) {
        lines.push({ kind: 'row', label: r.label, bars: r.bars });
        shownRows++;
      }
    });
  });

  const colorKeys = useMemo(() => [...new Set(model.lanes.flatMap(l => l.rows.flatMap(r => r.bars.map(b => b.colorKey))))].sort(), [model]);
  const colorMap = useMemo(() => textMap(props.colorMap), [props.colorMap]);
  const colorOf = (key: string) => valueColor(theme, colorMap, key, Math.max(0, colorKeys.indexOf(key)), opts.stableColors, pageId);

  const labelW = Math.min(size.w * 0.3, Math.max(60, ...lines.filter(l => l.kind === 'row').map(l => textWidth((l as any).label, 12) + 16)));
  const plotW = Math.max(40, size.w - labelW - 8);
  const pad = (model.max - model.min) * 0.02 || 3_600_000;
  const lo = model.min - pad;
  const hi = model.max + pad;
  const x = (ms: number) => labelW + ((ms - lo) / (hi - lo)) * plotW;
  const ticks = timeTicks(lo, hi, Math.max(2, Math.floor(plotW / 90)));
  const tickLabels = timeAxisLabels(ticks, timeAxisUnit(hi - lo, ticks));
  let yAt = AXIS_H;
  const placed = lines.map(l => {
    const y = yAt;
    yAt += l.kind === 'lane' ? LANE_H : ROW_H;
    return { ...l, y };
  });
  const svgH = yAt + 4;

  const startLabel = labelOf(cols, startField) || fieldLabel(startField, t);
  const endLabel = labelOf(cols, endField) || fieldLabel(endField, t);
  // cross-filter set by this chart: the chosen bars full, the rest muted
  const highlight = useCrossHighlight(component.id, props);
  const barOpacity = (b: GanttBar): number | undefined =>
    highlight.active
      ? highlight.opacity(b.rawLabel, laneField ? { [laneField]: b.rawLane === null || b.rawLane === undefined ? '' : String(b.rawLane) } : {})
      : undefined;
  const onBar = (b: GanttBar) =>
    emitPoint(opts, {
      componentId: component.id,
      pageId,
      queryName: props.queryName,
      chartType: 'gantt',
      x: b.rawLabel,
      groups: laneField ? { [laneField]: b.rawLane === null || b.rawLane === undefined ? '' : String(b.rawLane) } : {},
      row: b.row
    });

  const legend: LegendEntry[] = colorKeys.length > 1 && colorKeys.length <= 12 ? colorKeys.map(k => ({ label: k, color: colorOf(k) })) : [];
  const tableColumns: TableColumn[] = [
    ...(laneField ? [{ key: 'lane', label: labelOf(cols, laneField) || fieldLabel(laneField, t), align: 'left' as const }] : []),
    { key: 'label', label: labelOf(cols, labelField) || fieldLabel(labelField, t), align: 'left' },
    { key: 'start', label: startLabel, align: 'left' },
    { key: 'end', label: endLabel, align: 'left' },
    { key: 'duration', label: t('widget.gantt.duration', { defaultValue: 'Duration' }) }
  ];
  const flat = model.lanes.flatMap(l => l.rows.flatMap(r => r.bars.map(b => ({ lane: l.name, label: r.label, b }))));
  const exportRows = flat.map(({ lane, label, b }) => ({ lane, label, start: b.rawStart, end: b.open ? '' : b.rawEnd, duration: b.end - b.start }));
  const tableRows = flat.map(({ lane, label, b }) => ({
    lane,
    label,
    start: formatDateTime(b.start),
    end: b.open ? t('widget.gantt.open', { defaultValue: 'open' }) : formatDateTime(b.end),
    duration: durationText(b.end - b.start)
  }));
  const notes: string[] = [];
  if (allRows > shownRows)
    notes.push(t('widget.timeSeriesTable.cut', { defaultValue: '{{n}} more rows are not shown (at most {{max}}).', n: allRows - shownRows, max: maxRows }));
  if (model.skipped > 0) notes.push(t('widget.gantt.skipped', { defaultValue: '{{n}} rows without a readable start were skipped.', n: model.skipped }));
  const clickable = !!opts.pointClick;
  const nowX = x(effNow);

  return (
    <VizCard
      theme={theme}
      title={resolveI18n(component.content, t) || t('widget.gantt.title', { defaultValue: 'Gantt' })}
      showSummary={showSummary(component.properties)}
      summary={
        model.bars
          ? `${formatDateTime(model.min, 'date')} – ${formatDateTime(model.max, 'date')} · ` +
            t('widget.gantt.bars', { defaultValue: '{{n}} bars', n: model.bars })
          : undefined
      }
      legend={legend}
      loading={data.loading}
      error={data.error}
      empty={model.bars === 0 && !data.loading}
      emptyText={
        !startField ? t('widget.gantt.noStartField', { defaultValue: 'No start column (startField) configured' }) : resolveI18n(props.emptyText, t) || undefined
      }
      tableColumns={tableColumns}
      tableRows={tableRows}
      exportRows={exportRows}
      notes={notes}
      exportMenu={opts.exportMenu}
    >
      <div
        ref={ref}
        style={{ position: 'relative', width: '100%', height: '100%', overflowY: 'auto', overflowX: 'hidden' }}
        onMouseLeave={() => setHover(null)}
      >
        {size.w > 0 && model.bars > 0 && (
          <svg
            data-export="chart"
            width={size.w}
            height={svgH}
            role="img"
            style={{ display: 'block', fontFamily: MARKS.fontFamily }}
            aria-label={t('widget.gantt.aria', { defaultValue: 'Gantt chart with {{n}} bars', n: model.bars })}
          >
            {ticks.map((tk, i) => (
              <g key={tk}>
                <line x1={x(tk)} x2={x(tk)} y1={AXIS_H - 4} y2={svgH} stroke={theme.grid} />
                {tickLabels[i] && x(tk) + 3 + textWidth(tickLabels[i], 10) <= size.w && (
                  <text x={x(tk) + 3} y={AXIS_H - 9} fontSize={10} fill={theme.ink.muted}>
                    {tickLabels[i]}
                  </text>
                )}
              </g>
            ))}
            {placed.map((l, i) =>
              l.kind === 'lane' ? (
                <g key={`lane${i}`}>
                  <rect x={0} y={l.y} width={size.w} height={LANE_H} fill={theme.plane} />
                  <text x={6} y={l.y + LANE_H / 2} dominantBaseline="central" fontSize={11} fontWeight={600} fill={theme.ink.secondary}>
                    {l.name}
                  </text>
                </g>
              ) : (
                <g key={`row${i}`}>
                  <text x={labelW - 8} y={l.y + ROW_H / 2} textAnchor="end" dominantBaseline="central" fontSize={12} fill={theme.ink.primary}>
                    {l.label.length > 32 ? `${l.label.slice(0, 31)}…` : l.label}
                  </text>
                  {l.bars.map((b, k) => {
                    const x0 = x(b.start);
                    const w = Math.max(3, x(b.end) - x0);
                    const fill = colorOf(b.colorKey);
                    return (
                      <g
                        key={k}
                        style={{ cursor: clickable ? 'pointer' : 'default' }}
                        onClick={() => onBar(b)}
                        opacity={barOpacity(b)}
                        role={clickable ? 'button' : undefined}
                        aria-label={`${l.label}: ${formatDateTime(b.start)} – ${
                          b.open ? t('widget.gantt.open', { defaultValue: 'open' }) : formatDateTime(b.end)
                        }`}
                        onMouseMove={e => {
                          const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                          setHover({ bar: b, label: l.label, x: e.clientX - box.left, y: e.clientY - box.top });
                        }}
                      >
                        <rect x={x0} y={l.y + 5} width={w} height={ROW_H - 10} rx={3} fill={fill} fillOpacity={b.open ? 0.45 : 1} />
                        {b.open && (
                          <path d={`M${x0 + w},${l.y + 5}l5,${(ROW_H - 10) / 2}l-5,${(ROW_H - 10) / 2}`} fill="none" stroke={fill} strokeWidth={1.5} />
                        )}
                      </g>
                    );
                  })}
                </g>
              )
            )}
            {showToday && nowX >= labelW && nowX <= labelW + plotW && (
              <g pointerEvents="none">
                <line x1={nowX} x2={nowX} y1={AXIS_H - 6} y2={svgH} stroke={theme.ink.primary} strokeWidth={1.5} strokeDasharray="4 3" />
                <text x={nowX} y={9} textAnchor="middle" fontSize={10} fontWeight={600} fill={theme.ink.primary}>
                  {t('widget.gantt.now', { defaultValue: 'Now' })}
                </text>
              </g>
            )}
          </svg>
        )}
        {hover && (
          <HoverTip theme={theme} x={hover.x} y={hover.y} box={size}>
            <div style={{ color: theme.ink.secondary, marginBottom: 2 }}>
              {hover.label}
              {hover.bar.lane ? ` · ${hover.bar.lane}` : ''}
            </div>
            <div>
              {startLabel}: {formatDateTime(hover.bar.start)}
            </div>
            <div>
              {endLabel}: {hover.bar.open ? t('widget.gantt.open', { defaultValue: 'open' }) : formatDateTime(hover.bar.end)}
            </div>
            <div style={{ color: theme.ink.muted }}>
              {t('widget.gantt.duration', { defaultValue: 'Duration' })}: {durationText(hover.bar.end - hover.bar.start)}
              {hover.bar.open ? ` (${t('widget.gantt.untilNow', { defaultValue: 'until now' })})` : ''}
            </div>
            {colorField && (
              <div style={{ color: theme.ink.muted }}>
                {fieldLabel(colorField, t)}: {hover.bar.colorKey}
              </div>
            )}
          </HoverTip>
        )}
      </div>
    </VizCard>
  );
};

export default GanttComponent;
