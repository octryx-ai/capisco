import { usePlotMinHeight } from '../vizkit/plotHeight';
import { charsThatFit, shortenLabel } from '../vizkit/labelFit';
import { useChartBoxSize } from '../vizkit/useChartBoxSize';
import { useDatasetWidgetRows } from '../vizkit/useDatasetWidgetRows';
import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, useVizTheme, MARKS, seriesColor, sequentialStep, formatNumber, formatDateTime } from '../../viz';
import type { LegendEntry, TableColumn } from '../../viz';
import { useOptionalNavigate } from '../../hooks/useOptionalNavigate';
import { internalPageLink } from '../../utils/pageLink';
import { followInWindow } from '../../utils/pageWindow';
import { timeAxisLabels, timeAxisUnit } from './timeAxis';
import { fieldLabel } from '../../utils/fieldLabels';
import { SAMPLE_DATA, buildStateModel, parseJson } from './stateModel';
import { pinnedColor } from '../vizkit/colors';
import { textMap } from '../vizkit/options';
import { showSummary } from '../widgetSummary';

/**
 * State timeline (Grafana-style): one entity per track, one state with a period per segment. Its own SVG:
 * recharts knows no categorical time bars with segment boundaries derived from state changes.
 */

export const StateTimelineComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const props = component.properties || {};
  const plotMinHeight = usePlotMinHeight(component);

  const stateField = props.stateField || 'status';
  const timeField = props.timeField || 'timestamp';
  const maxTracks = Math.max(1, parseInt(props.maxTracks || '20', 10) || 20);
  const eventsMode = props.display === 'events';
  const markerField = props.markerField || '';
  const detailField = props.detailField || '';
  const stateColors = useMemo(() => textMap(props.stateColors), [props.stateColors]);
  const link = useMemo(() => parseJson(props.link), [props.link]);
  const navigate = useOptionalNavigate();

  const { rows, loading, error } = useDatasetWidgetRows(component, editMode, SAMPLE_DATA, 20000);
  const entityField = props.entityField || 'ticket_id';

  const colorField = props.colorField || '';
  const model = useMemo(
    () => buildStateModel(rows, { entityField, stateField, timeField, markerField, detailField, colorField, maxTracks }),
    [rows, entityField, stateField, timeField, maxTracks, markerField, detailField, colorField]
  );

  /** Colour of a state: fixed slot by order of first appearance. */
  const colorOf = useCallback(
    (state: string): string => {
      const idx = model.states.indexOf(state);
      return pinnedColor(theme, stateColors, state) ?? seriesColor(theme, idx < 0 ? 0 : idx);
    },
    [model.states, theme, stateColors]
  );
  /** With colorField the value picks a step of the sequential scale (no value = de-emphasised), else the state colours. */
  const fillOf = useCallback(
    (state: string, value: number | null): string => {
      if (!colorField) return colorOf(state);
      if (value === null || !model.range) return theme.deemphasis;
      const width = model.range.hi - model.range.lo;
      return sequentialStep(theme, width === 0 ? 0.5 : (value - model.range.lo) / width);
    },
    [colorField, colorOf, model.range, theme]
  );

  const span = model.tMax - model.tMin;

  // ---------------------------------------------------------------- Geometry
  const { ref: boxRef, size } = useChartBoxSize();

  const layout = useMemo(() => {
    const fs = MARKS.axisFontSize;
    const charW = fs * 0.6;
    // Track labels on the left: aligned to the longest entity, capped
    const left = Math.min(140, Math.max(36, ...model.entities.map(e => e.length * charW + 12)));
    const right = 8;
    const bottom = 22; // time axis
    // events: room above the first track for its flags
    const top = eventsMode && markerField ? 22 : 4;
    const plotW = Math.max(0, size.w - left - right);
    const plotH = Math.max(0, size.h - top - bottom);
    const rowH = model.entities.length > 0 ? plotH / model.entities.length : 0;
    // Bars never fill the whole band width; thinner with many tracks
    const barH = Math.max(2, Math.min(MARKS.barMaxThickness, rowH - MARKS.surfaceGap));
    // Thin out the labels when the rows become narrower than the type
    const stride = rowH > 0 ? Math.max(1, Math.ceil((fs + 3) / rowH)) : 1;
    const maxChars = Math.max(3, charsThatFit(left - 12, charW));
    return { left, right, top, bottom, plotW, plotH, rowH, barH, stride, maxChars };
  }, [size, model.entities, eventsMode, markerField]);

  /** Shown time range. Events get a margin so the first and last dot are not cut in half by the edge. */
  const domain = useMemo(() => {
    const pad = eventsMode ? Math.max(span * 0.03, 60_000) : 0;
    return { lo: model.tMin - pad, hi: model.tMax + pad };
  }, [model.tMin, model.tMax, span, eventsMode]);
  const toX = useCallback(
    (ms: number): number => layout.left + ((ms - domain.lo) / (domain.hi - domain.lo || 1)) * layout.plotW,
    [domain, layout.left, layout.plotW]
  );

  // Time axis: a few evenly spaced marks over the shown range (with the event margin: dots seconds apart would
  // otherwise pull all marks onto one spot) instead of pseudo-precision
  const timeTicks = useMemo(() => {
    if (!Number.isFinite(model.tMin) || !Number.isFinite(model.tMax)) return [];
    const count = layout.plotW > 480 ? 5 : layout.plotW > 240 ? 3 : 2;
    if (domain.hi === domain.lo) return [domain.lo];
    return Array.from({ length: count }, (_v, i) => domain.lo + ((domain.hi - domain.lo) * i) / (count - 1));
  }, [model.tMin, model.tMax, domain, layout.plotW]);

  /**
   * Short time formatting, unit chosen from the span and the ticks (see
   * timeAxis.ts): seconds for very short ranges, the time within a day, date
   * and time up to three days, beyond that the date.
   */
  const timeUnit = useMemo(() => timeAxisUnit(domain.hi - domain.lo, timeTicks), [domain, timeTicks]);
  const fmtTime = useCallback((ms: number): string => formatDateTime(ms, timeUnit), [timeUnit]);
  // A label that would run into the previous one is left out (its hairline stays).
  const tickLabels = useMemo(() => {
    const labels = timeAxisLabels(timeTicks, timeUnit);
    let lastEnd = -Infinity;
    return labels.map((label, i) => {
      if (!label) return label;
      const w = label.length * MARKS.axisFontSize * 0.6;
      const x = toX(timeTicks[i]);
      const start = i === 0 ? x : i === timeTicks.length - 1 ? x - w : x - w / 2;
      if (start < lastEnd + 8) return '';
      lastEnd = start + w;
      return label;
    });
  }, [timeTicks, timeUnit, toX]);

  // ---------------------------------------------------------------- Frame details
  const legend: LegendEntry[] = useMemo(() => {
    if (!colorField) return model.states.map(s => ({ label: s, color: colorOf(s) }));
    if (!model.range) return [];
    const { lo, hi } = model.range;
    return [lo, (lo + hi) / 2, hi].map(v => ({ label: formatNumber(v, Number.isInteger(v) ? 0 : 2), color: fillOf('', v) }));
  }, [colorField, model.states, model.range, colorOf, fillOf]);

  const subtitle = [
    `${fieldLabel(entityField, t)} / ${fieldLabel(stateField, t)}`,
    t('widget.statetimeline.trackCount', { defaultValue: '{{n}} tracks', n: formatNumber(model.entities.length) }),
    eventsMode
      ? t('widget.statetimeline.eventCount', { defaultValue: '{{n}} events', n: formatNumber(model.points.length) })
      : t('widget.statetimeline.segmentCount', { defaultValue: '{{n}} segments', n: formatNumber(model.segments.length) }),
    Number.isFinite(model.tMin) ? `${fmtTime(model.tMin)} – ${fmtTime(model.tMax)}` : null
  ]
    .filter(Boolean)
    .join(' · ');

  const notes: string[] = [];
  if (model.truncated) {
    notes.push(
      t('widget.statetimeline.tracksCapped', {
        defaultValue: 'Truncated: {{shown}} of {{all}} tracks drawn (order of appearance; limit {{limit}}).',
        shown: model.truncated.kept,
        all: model.truncated.all,
        limit: formatNumber(maxTracks)
      })
    );
  }
  if (model.skipped > 0) {
    notes.push(
      t('widget.statetimeline.skipped', {
        defaultValue: '{{n}} rows without a readable time value ({{field}}) were skipped.',
        n: formatNumber(model.skipped),
        field: timeField
      })
    );
  }
  if (model.entities.some(e => e.length > layout.maxChars)) {
    notes.push(
      t('widget.statetimeline.labelsShortened', {
        defaultValue: 'Track labels shortened (…); the full names are in the table.'
      })
    );
  }

  const tableColumns: TableColumn[] = eventsMode
    ? [
        { key: 'entity', label: fieldLabel(entityField, t), align: 'left' },
        { key: 'state', label: fieldLabel(stateField, t), align: 'left' },
        { key: 'at', label: fieldLabel(timeField, t), align: 'right' },
        ...(colorField ? [{ key: 'value', label: fieldLabel(colorField, t), align: 'right' as const }] : []),
        ...(markerField ? [{ key: 'marker', label: fieldLabel(markerField, t), align: 'left' as const }] : []),
        ...(detailField ? [{ key: 'detail', label: fieldLabel(detailField, t), align: 'left' as const }] : [])
      ]
    : [
        { key: 'entity', label: fieldLabel(entityField, t), align: 'left' },
        { key: 'state', label: fieldLabel(stateField, t), align: 'left' },
        { key: 'from', label: t('widget.from', { defaultValue: 'From' }), align: 'right' },
        { key: 'to', label: t('widget.until', { defaultValue: 'Until' }), align: 'right' },
        ...(colorField ? [{ key: 'value', label: fieldLabel(colorField, t), align: 'right' as const }] : [])
      ];
  const tableRows = useMemo(
    () =>
      eventsMode
        ? model.points.map(p => ({ entity: p.entity, state: p.state, at: formatDateTime(p.time, 'datetime'), value: p.value, marker: p.marker, detail: p.detail }))
        : model.segments.map(s => ({ entity: s.entity, state: s.state, from: fmtTime(s.start), to: fmtTime(s.end), value: s.value })),
    [eventsMode, model.points, model.segments, fmtTime]
  );
  const hrefOf = useCallback((p: { row: any }): string | null => (link ? internalPageLink(link, p.row) : null), [link]);
  const follow = (href: string) => {
    if (!followInWindow(link, href, undefined)) navigate(href);
  };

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
        title={resolveI18n(component.content, t) || t('widget.statetimeline.title', { defaultValue: 'State timeline' })}
        showSummary={showSummary(component.properties)}
        summary={subtitle}
        legend={legend}
        loading={loading}
        error={error}
        empty={(eventsMode ? model.points.length : model.segments.length) === 0 && !loading}
        emptyText={
          eventsMode
            ? t('widget.statetimeline.noEvents', { defaultValue: 'No events' })
            : t('widget.statetimeline.noChanges', { defaultValue: 'No state changes' })
        }
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100%', minHeight: plotMinHeight }}>
          {size.w > 0 && size.h > 0 && layout.rowH > 0 && (
            <svg width={size.w} height={size.h} style={{ display: 'block' }}>
              {/* Time axis: hairlines plus a few marks */}
              {timeTicks.map((tick, i) => {
                const x = toX(tick);
                const anchor = i === 0 ? 'start' : i === timeTicks.length - 1 ? 'end' : 'middle';
                return (
                  <g key={`t-${i}`}>
                    <line x1={x} x2={x} y1={layout.top} y2={layout.top + layout.plotH} stroke={theme.grid} strokeWidth={MARKS.gridWidth} />
                    {tickLabels[i] && (
                      <text x={x} y={layout.top + layout.plotH + 15} textAnchor={anchor} fontSize={MARKS.axisFontSize} fill={theme.ink.secondary}>
                        {tickLabels[i]}
                      </text>
                    )}
                  </g>
                );
              })}
              <line
                x1={layout.left}
                x2={layout.left + layout.plotW}
                y1={layout.top + layout.plotH}
                y2={layout.top + layout.plotH}
                stroke={theme.axis}
                strokeWidth={MARKS.gridWidth}
              />

              {/* Track labels on the left */}
              {model.entities.map((entity, i) =>
                i % layout.stride === 0 ? (
                  <text
                    key={`e-${entity}`}
                    x={layout.left - 8}
                    y={layout.top + i * layout.rowH + layout.rowH / 2 + 4}
                    textAnchor="end"
                    fontSize={MARKS.axisFontSize}
                    fill={theme.ink.secondary}
                  >
                    {shortenLabel(entity, layout.maxChars)}
                  </text>
                ) : null
              )}

              {/* events: a thin lane per track, a dot per row, flags for markers */}
              {eventsMode &&
                model.entities.map((entity, i) => {
                  const y = layout.top + i * layout.rowH + layout.rowH / 2;
                  return (
                    <line
                      key={`lane-${entity}`}
                      x1={layout.left}
                      x2={layout.left + layout.plotW}
                      y1={y}
                      y2={y}
                      stroke={theme.grid}
                      strokeWidth={Math.min(6, Math.max(2, layout.rowH / 6))}
                      strokeLinecap="round"
                    />
                  );
                })}
              {eventsMode &&
                model.points.map((p, i) => {
                  const row = model.entities.indexOf(p.entity);
                  if (row < 0 || !p.marker) return null;
                  const x = toX(p.time);
                  const cy = layout.top + row * layout.rowH + layout.rowH / 2;
                  const y1 = Math.max(2, cy - Math.min(30, layout.rowH / 2 + 8));
                  // In the right part of the plot the flag points left, so its text stays inside the chart
                  const left = x > layout.left + layout.plotW * 0.6;
                  return (
                    <g key={`flag-${i}`}>
                      <line x1={x} x2={x} y1={cy - 7} y2={y1} stroke={theme.ink.primary} strokeWidth={1} />
                      <path d={left ? `M${x},${y1} l-9,4 l9,4 z` : `M${x},${y1} l9,4 l-9,4 z`} fill={theme.ink.primary} />
                      <text x={left ? x - 12 : x + 12} y={y1 + 8} textAnchor={left ? 'end' : 'start'} fontSize={MARKS.axisFontSize} fill={theme.ink.primary}>
                        {shortenLabel(p.marker, 60)}
                      </text>
                    </g>
                  );
                })}
              {eventsMode &&
                model.points.map((p, i) => {
                  const row = model.entities.indexOf(p.entity);
                  if (row < 0) return null;
                  const href = hrefOf(p);
                  const r = Math.max(3, Math.min(6, layout.rowH / 5));
                  return (
                    <circle
                      key={`pt-${i}`}
                      cx={toX(p.time)}
                      cy={layout.top + row * layout.rowH + layout.rowH / 2}
                      r={r}
                      fill={fillOf(p.state, p.value)}
                      stroke={theme.surface}
                      strokeWidth={2}
                      style={href ? { cursor: 'pointer' } : undefined}
                      onClick={href ? () => follow(href) : undefined}
                    >
                      <title>{[formatDateTime(p.time, 'datetime'), p.state, p.marker, p.detail].filter(Boolean).join(' · ')}</title>
                    </circle>
                  );
                })}

              {/* Segments: 2px gap instead of a border; tooltip as title */}
              {!eventsMode &&
                model.segments.map((seg, i) => {
                  const row = model.entities.indexOf(seg.entity);
                  if (row < 0) return null;
                  const x = toX(seg.start);
                  const w = Math.max(1, toX(seg.end) - x - MARKS.surfaceGap / 2);
                  const y = layout.top + row * layout.rowH + (layout.rowH - layout.barH) / 2;
                  const href = hrefOf(seg);
                  return (
                    <rect
                      key={i}
                      x={x}
                      y={y}
                      width={w}
                      height={layout.barH}
                      rx={2}
                      fill={fillOf(seg.state, seg.value)}
                      style={href ? { cursor: 'pointer' } : undefined}
                      onClick={href ? () => follow(href) : undefined}
                    >
                      <title>{`${seg.state}${seg.value !== null ? ` (${formatNumber(seg.value, Number.isInteger(seg.value) ? 0 : 2)})` : ''}: ${fmtTime(seg.start)} – ${fmtTime(seg.end)}`}</title>
                    </rect>
                  );
                })}
            </svg>
          )}
        </div>
      </ChartFrame>
    </div>
  );
};

export default StateTimelineComponent;
