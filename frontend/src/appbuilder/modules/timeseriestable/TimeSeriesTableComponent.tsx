import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowRight, ArrowUp, AlertTriangle } from 'lucide-react';
import type { ComponentRenderProps } from '../registry';
import { useVizTheme, MARKS, tabularNums } from '../../viz';
import type { TableColumn, VizTheme } from '../../viz';
import { resolveI18n } from '../../utils/textResolve';
import { fieldLabel } from '../../utils/fieldLabels';
import { formatDateTime } from '../../viz/format';
import {
  VizCard,
  aggOf,
  byRole,
  emitPoint,
  fieldOr,
  formatOf,
  intProp,
  labelOf,
  listOf,
  useCrossHighlight,
  useWidgetRows,
  valueText,
  vizOptions
} from '../vizkit';
import type { ColumnMeta } from '../vizkit';
import { buildLong, buildWide, sortRows, toneOf } from './timeSeriesTableModel';
import type { CompareMode, SortKey, TsRow } from './timeSeriesTableModel';
import { Spark, sparkPath } from './Spark';
import { showSummary } from '../widgetSummary';

/**
 * Time-series table: one row per entity with the current value, a sparkline of the range and the change
 * against the previous point, the first point or a comparison column of a chart query. The change can carry
 * a direction colour (an increase is bad for error counts, good for a success rate) - always with an arrow,
 * never colour alone.
 */
const SAMPLE = [
  'shop-alpha.example',
  'travel-beta.example',
  'games-gamma.example',
  'tickets-delta.example',
  'fashion-eps.example',
  'media-zeta.example'
].flatMap((store, k) =>
  Array.from({ length: 14 }, (_, i) => ({
    store,
    day: new Date(Date.UTC(2026, 9, 20 + i)).toISOString().slice(0, 10),
    returns: Math.max(0, Math.round(30 + 12 * k + 6 * Math.sin(i / 2 + k) + (k === 2 ? i * 3 : k === 4 ? -i * 1.5 : 0)))
  }))
);

const SPARK_W = 120;
const SPARK_H = 24;

type ColorRule = 'none' | 'upBad' | 'upGood';

const changeColor = (theme: VizTheme, rule: ColorRule, change: number | null): string => {
  const tone = toneOf(change);
  if (rule === 'none' || tone === 'flat') return theme.ink.secondary;
  const bad = (rule === 'upBad') === (tone === 'up');
  return bad ? theme.status.critical : theme.status.good;
};

export const TimeSeriesTableComponent: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const props = component.properties || {};
  const opts = vizOptions(props);
  const data = useWidgetRows(component, editMode, SAMPLE);
  const cols = data.columns;

  // fields: configured, else the chart answer's roles (x = time, first split = entity, metrics = values)
  const timeField = fieldOr(props.timeField, cols, 'x', 0, data.sample ? 'day' : '');
  const entityField = fieldOr(props.entityField, cols, 'group', 0, data.sample ? 'store' : '');
  const configuredValues = listOf(props.valueFields);
  const valueFields = configuredValues.length
    ? configuredValues
    : entityField
      ? [fieldOr('', cols, 'metric', 0, data.sample ? 'returns' : '')].filter(Boolean)
      : byRole(cols, 'metric').map(c => c.name);
  const valueField = valueFields[0] || '';
  const agg = aggOf(props.agg, 'sum');
  const compareCol = (metric: string): string =>
    String(props.compareField || '').trim() ||
    byRole(cols, 'compare').find((c: ColumnMeta) => c.metric === metric && (c.output || 'actual') === 'actual')?.name ||
    '';
  const modeProp = String(props.compare || '');
  const mode: CompareMode =
    modeProp === 'first' || modeProp === 'previous' || modeProp === 'column' ? (modeProp as CompareMode) : compareCol(valueField) ? 'column' : 'previous';
  const changeAs = String(props.changeAs || 'percent') === 'absolute' ? 'absolute' : 'percent';
  const rule: ColorRule = props.colorRule === 'upBad' || props.colorRule === 'upGood' ? props.colorRule : 'none';
  const alertAbove =
    props.alertAbove !== undefined && String(props.alertAbove).trim() !== '' && Number.isFinite(Number(props.alertAbove)) ? Number(props.alertAbove) : null;
  const maxRows = intProp(props.maxRows, 50, 1, 500);
  const format = formatOf(cols, valueField, props.valueFormat);

  const model = useMemo(
    () =>
      entityField
        ? buildLong(data.rows, entityField, timeField, valueField, agg, mode, mode === 'column' ? compareCol(valueField) : '')
        : buildWide(
            data.rows,
            timeField,
            valueFields,
            Object.fromEntries(valueFields.map(f => [f, labelOf(cols, f) || fieldLabel(f, t)])),
            mode,
            Object.fromEntries(valueFields.map(f => [f, mode === 'column' ? compareCol(f) : '']))
          ),
    [data.rows, entityField, timeField, valueFields.join(','), agg, mode, cols]
  );

  const initialSort = (['label', 'current', 'change', 'changePct'] as SortKey[]).includes(props.sortBy) ? (props.sortBy as SortKey) : 'current';
  const [sort, setSort] = useState<{ by: SortKey; desc: boolean }>({ by: initialSort, desc: props.sortDir !== 'asc' });
  const sorted = useMemo(() => sortRows(model.rows, sort.by, sort.desc), [model.rows, sort]);
  const shown = sorted.slice(0, maxRows);

  const fmt = (row: TsRow) => (entityField ? format : formatOf(cols, String(row.raw), props.valueFormat));
  const changeText = (r: TsRow) =>
    changeAs === 'absolute'
      ? r.change === null
        ? '–'
        : `${r.change > 0 ? '+' : ''}${valueText(r.change, fmt(r))}`
      : r.changePct === null
        ? '–'
        : valueText(r.changePct, 'delta');
  const compareLabel =
    mode === 'column'
      ? t('widget.timeSeriesTable.vsColumn', { defaultValue: 'vs. comparison' })
      : mode === 'first'
        ? t('widget.timeSeriesTable.vsFirst', { defaultValue: 'vs. start' })
        : t('widget.timeSeriesTable.vsPrevious', { defaultValue: 'vs. previous' });

  // cross-filter set by this table: the chosen rows full, the rest muted
  const highlight = useCrossHighlight(component.id, props);
  const rowOpacity = (r: TsRow): number | undefined =>
    highlight.active
      ? highlight.opacity(r.lastRaw, entityField ? { [entityField]: r.raw === null || r.raw === undefined ? '' : String(r.raw) } : {})
      : undefined;

  const onRow = (r: TsRow) =>
    emitPoint(opts, {
      componentId: component.id,
      pageId,
      queryName: props.queryName,
      chartType: 'timeseriestable',
      x: r.lastRaw,
      groups: entityField ? { [entityField]: r.raw === null || r.raw === undefined ? '' : String(r.raw) } : {},
      value: r.current,
      series: { key: entityField ? valueField : String(r.raw), label: r.label },
      row: entityField ? { [entityField]: r.raw, [timeField]: r.lastRaw, [valueField]: r.current } : { [timeField]: r.lastRaw, [String(r.raw)]: r.current }
    });

  const entityLabel = entityField ? labelOf(cols, entityField) || fieldLabel(entityField, t) : t('widget.timeSeriesTable.metric', { defaultValue: 'Metric' });
  const header = (key: SortKey | null, text: string, align: 'left' | 'right' = 'right') => (
    <th
      scope="col"
      aria-sort={key && sort.by === key ? (sort.desc ? 'descending' : 'ascending') : undefined}
      style={{
        textAlign: align,
        padding: '4px 8px',
        fontWeight: 600,
        fontSize: '11px',
        color: theme.ink.secondary,
        borderBottom: `1px solid ${theme.grid}`,
        position: 'sticky',
        top: 0,
        background: theme.surface,
        whiteSpace: 'nowrap'
      }}
    >
      {key ? (
        <button
          type="button"
          onClick={() => setSort(s => ({ by: key, desc: s.by === key ? !s.desc : key !== 'label' }))}
          style={{ background: 'transparent', border: 'none', padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer', minHeight: MARKS.hitTarget }}
        >
          {text}
          {sort.by === key ? (sort.desc ? ' ↓' : ' ↑') : ''}
        </button>
      ) : (
        text
      )}
    </th>
  );

  const tableColumns: TableColumn[] = [
    { key: 'label', label: entityLabel, align: 'left' },
    { key: 'current', label: t('widget.timeSeriesTable.current', { defaultValue: 'Current' }) },
    { key: 'previous', label: t('widget.timeSeriesTable.previous', { defaultValue: 'Compared with' }) },
    { key: 'change', label: t('widget.timeSeriesTable.change', { defaultValue: 'Change' }) },
    { key: 'changePct', label: t('widget.timeSeriesTable.changePct', { defaultValue: 'Change %' }) }
  ];
  const exportRows = sorted.map(r => ({ label: r.label, current: r.current, previous: r.previous, change: r.change, changePct: r.changePct }));
  const tableRows = sorted.map(r => ({
    label: r.label,
    current: valueText(r.current, fmt(r)),
    previous: valueText(r.previous, fmt(r)),
    change: r.change === null ? '–' : valueText(r.change, fmt(r)),
    changePct: r.changePct === null ? '–' : valueText(r.changePct, 'delta')
  }));

  const exportSvg = () =>
    tableSvg(
      theme,
      shown,
      entityLabel,
      compareLabel,
      changeText,
      r => changeColor(theme, rule, r.change),
      r => valueText(r.current, fmt(r)),
      { current: t('widget.timeSeriesTable.current', { defaultValue: 'Current' }), trend: t('widget.timeSeriesTable.trend', { defaultValue: 'Trend' }) }
    );

  const notes: string[] = [];
  if (sorted.length > shown.length)
    notes.push(
      t('widget.timeSeriesTable.cut', { defaultValue: '{{n}} more rows are not shown (at most {{max}}).', n: sorted.length - shown.length, max: maxRows })
    );
  if (model.skipped > 0) notes.push(t('widget.calendar.skipped', { defaultValue: '{{n}} rows without a readable date were skipped.', n: model.skipped }));
  const allPoints = model.rows.flatMap(r => r.points);
  const range = allPoints.length ? [Math.min(...allPoints.map(p => p.t)), Math.max(...allPoints.map(p => p.t))] : null;
  const clickable = !!opts.pointClick;

  return (
    <VizCard
      theme={theme}
      title={resolveI18n(component.content, t) || t('widget.timeSeriesTable.title', { defaultValue: 'Time series' })}
      showSummary={showSummary(component.properties)}
      summary={[
        range ? `${formatDateTime(range[0], 'date')} – ${formatDateTime(range[1], 'date')}` : '',
        entityField ? labelOf(cols, valueField) || fieldLabel(valueField, t) : '',
        compareLabel
      ]
        .filter(Boolean)
        .join(' · ')}
      loading={data.loading}
      error={data.error}
      empty={model.rows.length === 0 && !data.loading}
      emptyText={
        !timeField
          ? t('widget.timeSeriesTable.noTimeField', { defaultValue: 'No time column (timeField) configured' })
          : resolveI18n(props.emptyText, t) || undefined
      }
      tableColumns={tableColumns}
      tableRows={tableRows}
      exportRows={exportRows}
      exportSvg={exportSvg}
      notes={notes}
      exportMenu={opts.exportMenu}
    >
      <div style={{ height: '100%', overflow: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', fontFamily: MARKS.fontFamily, color: theme.ink.primary }}>
          <thead>
            <tr>
              {header('label', entityLabel, 'left')}
              {header('current', t('widget.timeSeriesTable.current', { defaultValue: 'Current' }))}
              {header(null, t('widget.timeSeriesTable.trend', { defaultValue: 'Trend' }), 'left')}
              {header(changeAs === 'absolute' ? 'change' : 'changePct', `${t('widget.timeSeriesTable.change', { defaultValue: 'Change' })} ${compareLabel}`)}
            </tr>
          </thead>
          <tbody>
            {shown.map(r => {
              const alert = alertAbove !== null && r.current !== null && r.current > alertAbove;
              const tone = toneOf(r.change);
              const Arrow = tone === 'up' ? ArrowUp : tone === 'down' ? ArrowDown : ArrowRight;
              const cColor = changeColor(theme, rule, r.change);
              return (
                <tr
                  key={r.key}
                  onClick={clickable ? () => onRow(r) : undefined}
                  tabIndex={clickable ? 0 : undefined}
                  onKeyDown={
                    clickable
                      ? e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onRow(r);
                          }
                        }
                      : undefined
                  }
                  style={{ cursor: clickable ? 'pointer' : 'default', borderBottom: `1px solid ${theme.grid}`, opacity: rowOpacity(r) }}
                  onMouseEnter={e => {
                    e.currentTarget.style.background = theme.plane;
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <td style={{ padding: '4px 8px', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.label}>
                    {r.label}
                  </td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap', ...tabularNums }}>
                    {alert && (
                      <AlertTriangle
                        size={12}
                        color={theme.status.critical}
                        aria-label={t('widget.timeSeriesTable.alert', { defaultValue: 'Above the alert value' })}
                        style={{ marginRight: 4, verticalAlign: '-2px' }}
                      />
                    )}
                    <span style={alert ? { color: theme.status.critical } : undefined}>{valueText(r.current, fmt(r))}</span>
                  </td>
                  <td style={{ padding: '2px 8px', width: SPARK_W + 16 }}>
                    <span
                      title={r.points.length ? `${formatDateTime(r.points[0].t, 'date')} – ${formatDateTime(r.points[r.points.length - 1].t, 'date')}` : ''}
                    >
                      <Spark points={r.points} w={SPARK_W} h={SPARK_H} color={theme.categorical[0]} ink={theme.ink.primary} />
                    </span>
                  </td>
                  <td
                    style={{ padding: '4px 8px', textAlign: 'right', whiteSpace: 'nowrap', color: cColor, ...tabularNums }}
                    title={r.previous !== null ? `${compareLabel}: ${valueText(r.previous, fmt(r))}` : undefined}
                  >
                    <Arrow size={12} aria-hidden="true" style={{ marginRight: 3, verticalAlign: '-2px' }} />
                    {changeText(r)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </VizCard>
  );
};

/** The table as one detached SVG for the PNG export (the frame adds title and legend). */
const tableSvg = (
  theme: VizTheme,
  rows: TsRow[],
  entity: string,
  compare: string,
  changeText: (r: TsRow) => string,
  changeInk: (r: TsRow) => string,
  currentText: (r: TsRow) => string,
  labels: { current: string; trend: string }
): SVGSVGElement | null => {
  if (typeof document === 'undefined') return null;
  const NS = 'http://www.w3.org/2000/svg';
  const W = 560;
  const RH = 30;
  const svg = document.createElementNS(NS, 'svg');
  const H = (rows.length + 1) * RH + 4;
  svg.setAttribute('width', String(W));
  svg.setAttribute('height', String(H));
  svg.setAttribute('font-family', MARKS.fontFamily);
  const text = (x: number, y: number, s: string, fill: string, anchor = 'start', weight = '400', size = 12) => {
    const n = document.createElementNS(NS, 'text');
    n.setAttribute('x', String(x));
    n.setAttribute('y', String(y));
    n.setAttribute('fill', fill);
    n.setAttribute('font-size', String(size));
    n.setAttribute('text-anchor', anchor);
    n.setAttribute('font-weight', weight);
    n.textContent = s;
    svg.appendChild(n);
  };
  text(0, 18, entity, theme.ink.secondary, 'start', '600', 11);
  text(300, 18, labels.current, theme.ink.secondary, 'end', '600', 11);
  text(320, 18, labels.trend, theme.ink.secondary, 'start', '600', 11);
  text(W, 18, compare, theme.ink.secondary, 'end', '600', 11);
  rows.forEach((r, i) => {
    const y = (i + 1) * RH;
    const line = document.createElementNS(NS, 'line');
    line.setAttribute('x1', '0');
    line.setAttribute('x2', String(W));
    line.setAttribute('y1', String(y + 2));
    line.setAttribute('y2', String(y + 2));
    line.setAttribute('stroke', theme.grid);
    svg.appendChild(line);
    text(0, y + 21, r.label.length > 34 ? `${r.label.slice(0, 33)}…` : r.label, theme.ink.primary);
    text(300, y + 21, currentText(r), theme.ink.primary, 'end', '600');
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', `translate(320,${y + 5})`);
    const { d } = sparkPath(r.points, SPARK_W, SPARK_H);
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', theme.categorical[0]);
    p.setAttribute('stroke-width', '1.75');
    g.appendChild(p);
    svg.appendChild(g);
    text(W, y + 21, changeText(r), changeInk(r), 'end');
  });
  return svg;
};

export default TimeSeriesTableComponent;
