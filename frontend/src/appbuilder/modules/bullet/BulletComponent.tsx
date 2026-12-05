import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';
import { useVizTheme, MARKS, textWidth } from '../../viz';
import type { TableColumn } from '../../viz';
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
  mixColor,
  useBoxSize,
  useCrossHighlight,
  useWidgetRows,
  valueText,
  vizOptions
} from '../vizkit';
import { buildBullets, parseRanges, sharedDomain, versusTarget } from './bulletModel';
import type { Bullet } from './bulletModel';
import { showSummary } from '../widgetSummary';

/**
 * Bullet: actual against target, horizontal, one row per label. The qualitative ranges lie behind as
 * neutral bands (darkest = the poor range: the lowest one when higher is better, the highest when lower is
 * better), the actual value is a slim bar, the target a vertical tick.
 */
const SAMPLE = [
  { tenant: 'Tenant A', catch_rate: 0.71, target: 0.75, poor: 0.5, fair: 0.7, good: 1 },
  { tenant: 'Tenant B', catch_rate: 0.82, target: 0.75, poor: 0.5, fair: 0.7, good: 1 },
  { tenant: 'Tenant C', catch_rate: 0.58, target: 0.7, poor: 0.5, fair: 0.7, good: 1 },
  { tenant: 'Tenant D', catch_rate: 0.77, target: 0.8, poor: 0.5, fair: 0.7, good: 1 }
];

const VALUE_W = 132;

export const BulletComponent: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const props = component.properties || {};
  const opts = vizOptions(props);
  const data = useWidgetRows(component, editMode, SAMPLE);
  const cols = data.columns;
  const metrics = byRole(cols, 'metric').map(c => c.name);
  const labelField = fieldOr(props.labelField, cols, 'x', 0, data.sample ? 'tenant' : '');
  const valueField = fieldOr(props.valueField, cols, 'metric', 0, data.sample ? 'catch_rate' : '');
  const targetField = fieldOr(props.targetField, cols, 'metric', 1, data.sample ? 'target' : '');
  const rangeFields = listOf(props.rangeFields).length ? listOf(props.rangeFields) : data.sample ? ['poor', 'fair', 'good'] : metrics.slice(2);
  const fixedRanges = parseRanges(props.ranges);
  const lowerIsBetter = props.direction === 'lowerIsBetter';
  const shared = String(props.sharedScale ?? 'false') === 'true';
  const maxRows = intProp(props.maxRows, 20, 1, 100);
  const format = formatOf(cols, valueField, props.valueFormat);
  const valueLabel = labelOf(cols, valueField) || fieldLabel(valueField, t);
  const targetLabel = labelOf(cols, targetField) || t('widget.bullet.target', { defaultValue: 'Target' });

  const all = useMemo(
    () =>
      !valueField
        ? []
        : buildBullets(data.rows, {
            labelField,
            valueField,
            targetField,
            rangeFields,
            ranges: fixedRanges,
            maxField: String(props.maxField || ''),
            fallbackLabel: valueLabel || t('widget.bullet.value', { defaultValue: 'Value' })
          }),
    [data.rows, labelField, valueField, targetField, rangeFields.join(','), fixedRanges.join(','), props.maxField, valueLabel]
  );
  const bullets = all.slice(0, maxRows);
  const domain = useMemo(() => sharedDomain(bullets), [bullets]);
  const { ref, size } = useBoxSize();
  const [hover, setHover] = useState<{ b: Bullet; x: number; y: number } | null>(null);

  const labelW = Math.min(size.w * 0.32, Math.max(40, ...bullets.map(b => textWidth(b.label, 12) + 14)));
  const axisH = shared ? 20 : 0;
  const rowH = bullets.length ? Math.max(26, Math.min(52, (size.h - axisH) / bullets.length)) : 0;
  const plotW = Math.max(20, size.w - labelW - VALUE_W);
  const svgH = bullets.length * rowH + axisH;

  // neutral bands: the poor range darkest
  const bandColor = (i: number, n: number) => {
    const rank = lowerIsBetter ? n - 1 - i : i;
    return mixColor(theme.ink.muted, theme.surface, 0.62 + (0.3 * rank) / Math.max(1, n - 1));
  };
  const bar = theme.categorical[0];

  // cross-filter set by this widget: the chosen rows full, the rest muted
  const highlight = useCrossHighlight(component.id, props);

  const onClick = (b: Bullet) =>
    emitPoint(opts, {
      componentId: component.id,
      pageId,
      queryName: props.queryName,
      chartType: 'bullet',
      x: b.raw ?? b.label,
      value: b.actual,
      series: { key: valueField, label: valueLabel },
      row: { [labelField || 'label']: b.raw ?? b.label, [valueField]: b.actual, ...(targetField ? { [targetField]: b.target } : {}) }
    });

  const tableColumns: TableColumn[] = [
    { key: 'label', label: fieldLabel(labelField, t) || t('widget.bullet.row', { defaultValue: 'Row' }), align: 'left' },
    { key: 'actual', label: valueLabel || t('widget.bullet.value', { defaultValue: 'Value' }) },
    { key: 'target', label: targetLabel },
    { key: 'vs', label: t('widget.bullet.vsTarget', { defaultValue: 'vs. target' }) },
    { key: 'ranges', label: t('widget.bullet.ranges', { defaultValue: 'Ranges' }) }
  ];
  const exportRows = all.map(b => ({ label: b.label, actual: b.actual, target: b.target, vs: versusTarget(b), ranges: b.ranges.join(' / ') }));
  const tableRows = all.map(b => ({
    label: b.label,
    actual: valueText(b.actual, format),
    target: valueText(b.target, format),
    vs: versusTarget(b) === null ? '–' : valueText(versusTarget(b), 'delta'),
    ranges: b.ranges.map(r => valueText(r, format)).join(' / ')
  }));
  const notes: string[] = [];
  if (all.length > bullets.length)
    notes.push(
      t('widget.timeSeriesTable.cut', { defaultValue: '{{n}} more rows are not shown (at most {{max}}).', n: all.length - bullets.length, max: maxRows })
    );
  const clickable = !!opts.pointClick;

  return (
    <VizCard
      theme={theme}
      title={resolveI18n(component.content, t) || t('widget.bullet.title', { defaultValue: 'Actual vs. target' })}
      showSummary={showSummary(component.properties)}
      summary={[valueLabel, targetField ? `${t('widget.bullet.tick', { defaultValue: 'tick' })} = ${targetLabel}` : ''].filter(Boolean).join(' · ')}
      loading={data.loading}
      error={data.error}
      empty={bullets.length === 0 && !data.loading}
      emptyText={
        !valueField
          ? t('widget.bullet.noValueField', { defaultValue: 'No value column (valueField) configured' })
          : resolveI18n(props.emptyText, t) || undefined
      }
      tableColumns={tableColumns}
      tableRows={tableRows}
      exportRows={exportRows}
      notes={notes}
      exportMenu={opts.exportMenu}
    >
      <div ref={ref} style={{ position: 'relative', width: '100%', height: '100%', overflowY: 'auto' }} onMouseLeave={() => setHover(null)}>
        {size.w > 0 && bullets.length > 0 && (
          <svg
            data-export="chart"
            width={size.w}
            height={svgH}
            role="img"
            style={{ display: 'block', fontFamily: MARKS.fontFamily }}
            aria-label={t('widget.bullet.aria', { defaultValue: '{{n}} values against their target', n: bullets.length })}
          >
            {bullets.map((b, i) => {
              const lo = shared ? domain.min : b.min;
              const hi = shared ? domain.max : b.max;
              const x = (v: number) => labelW + ((v - lo) / (hi - lo)) * plotW;
              const y = i * rowH;
              const bandH = Math.min(22, rowH - 8);
              const top = y + (rowH - bandH) / 2;
              const ranges = b.ranges.length ? b.ranges : [hi];
              const vs = versusTarget(b);
              return (
                <g
                  key={b.key}
                  style={{ cursor: clickable ? 'pointer' : 'default' }}
                  onClick={() => onClick(b)}
                  opacity={highlight.active ? highlight.opacity(b.raw ?? b.label) : undefined}
                  role={clickable ? 'button' : undefined}
                  aria-label={`${b.label}: ${valueText(b.actual, format)}${b.target !== null ? ` / ${valueText(b.target, format)}` : ''}`}
                  onMouseMove={e => {
                    const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                    setHover({ b, x: e.clientX - box.left, y: e.clientY - box.top });
                  }}
                >
                  <rect x={0} y={y} width={size.w} height={rowH} fill="transparent" />
                  <text x={labelW - 10} y={y + rowH / 2} textAnchor="end" dominantBaseline="central" fontSize={12} fill={theme.ink.primary}>
                    {b.label.length > 28 ? `${b.label.slice(0, 27)}…` : b.label}
                  </text>
                  {ranges.map((r, k) => {
                    const from = k === 0 ? lo : ranges[k - 1];
                    return (
                      <rect
                        key={k}
                        x={x(Math.max(lo, from))}
                        y={top}
                        width={Math.max(0, x(Math.min(hi, r)) - x(Math.max(lo, from)))}
                        height={bandH}
                        fill={bandColor(k, ranges.length)}
                        rx={k === 0 ? 3 : 0}
                      />
                    );
                  })}
                  {b.actual !== null &&
                    (() => {
                      const clamp = (v: number) => Math.max(lo, Math.min(hi, v));
                      const base = clamp(0);
                      const end = clamp(b.actual);
                      return <rect x={x(Math.min(base, end))} y={top + bandH / 3} width={Math.abs(x(end) - x(base))} height={bandH / 3} fill={bar} rx={2} />;
                    })()}
                  {b.target !== null && b.target >= lo && b.target <= hi && (
                    <line x1={x(b.target)} x2={x(b.target)} y1={top + 2} y2={top + bandH - 2} stroke={theme.ink.primary} strokeWidth={2.5} />
                  )}
                  <text
                    x={labelW + plotW + 10}
                    y={y + rowH / 2 - (b.target !== null && rowH >= 34 ? 7 : 0)}
                    dominantBaseline="central"
                    fontSize={12}
                    fontWeight={600}
                    fill={theme.ink.primary}
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {valueText(b.actual, format)}
                  </text>
                  {b.target !== null && rowH >= 34 && (
                    <text
                      x={labelW + plotW + 10}
                      y={y + rowH / 2 + 8}
                      dominantBaseline="central"
                      fontSize={10}
                      fill={theme.ink.muted}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {`${targetLabel} ${valueText(b.target, format)}${vs !== null ? ` · ${valueText(vs, 'delta')}` : ''}`}
                    </text>
                  )}
                </g>
              );
            })}
            {shared &&
              domain.ticks.map(tk => {
                const xx = labelW + ((tk - domain.min) / (domain.max - domain.min)) * plotW;
                return (
                  <g key={tk}>
                    <line x1={xx} x2={xx} y1={bullets.length * rowH} y2={bullets.length * rowH + 4} stroke={theme.axis} />
                    <text x={xx} y={bullets.length * rowH + 14} textAnchor="middle" fontSize={10} fill={theme.ink.muted}>
                      {valueText(tk, format)}
                    </text>
                  </g>
                );
              })}
          </svg>
        )}
        {hover && (
          <HoverTip theme={theme} x={hover.x} y={hover.y} box={size}>
            <div style={{ color: theme.ink.secondary, marginBottom: 2 }}>{hover.b.label}</div>
            <div>
              <strong>{valueText(hover.b.actual, format)}</strong> {valueLabel}
            </div>
            {hover.b.target !== null && (
              <div style={{ color: theme.ink.muted }}>
                {targetLabel}: {valueText(hover.b.target, format)}
                {versusTarget(hover.b) !== null ? ` (${valueText(versusTarget(hover.b), 'delta')})` : ''}
              </div>
            )}
            {hover.b.ranges.length > 0 && (
              <div style={{ color: theme.ink.muted }}>
                {t('widget.bullet.ranges', { defaultValue: 'Ranges' })}: {hover.b.ranges.map(r => valueText(r, format)).join(' / ')}
              </div>
            )}
          </HoverTip>
        )}
      </div>
    </VizCard>
  );
};

export default BulletComponent;
