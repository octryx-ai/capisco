import React, { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid } from 'recharts';
import { ChartFrame, tooltipStyle } from '../../viz/ChartFrame';
import type { TableColumn } from '../../viz/ChartFrame';
import { MARKS, seriesColor, VizTheme } from '../../viz/theme';
import { YAxisTitle } from './axisTitle';
import { applyFormat, formatPercent } from '../../viz/format';
import { resolveI18n } from '../../utils/textResolve';
import { tenantDisplay, tenantName, useTenants } from '../../utils/tenants';
import { fprTicks, observedRoc, tickPercent, tooltipFields } from './observedRoc';
import { observedText } from './observedText';

type ActivePoint = { key: string; label: string; point: { fpr: number; tpr: number; source: Record<string, unknown> } };

export const ObservedRocChart: React.FC<{
  rows: Record<string, unknown>[];
  p: Record<string, string>;
  theme: VizTheme;
  title: string;
  loading: boolean;
  error: string | null;
  truncated: boolean;
}> = ({ rows, p, theme, title, loading, error, truncated }) => {
  const { t } = useTranslation();
  const [hover, setHover] = useState<ActivePoint | null>(null);
  const [focused, setFocused] = useState<ActivePoint | null>(null);
  const tooltipId = useId();
  const text = observedText(t);
  // seriesFormat 'tenant': the series field carries a tenant id - the legend shows the tenant's NAME
  // (same register as the tenant column of a table), never the bare number
  const tenantSeries = p.seriesFormat === 'tenant';
  const tenantsLoaded = useTenants(tenantSeries);
  const seriesName = useMemo(() => (tenantSeries ? (raw: string) => tenantName(raw) || raw : undefined), [tenantSeries, tenantsLoaded]);
  const model = useMemo(
    () =>
      observedRoc(rows, {
        fprField: p.fprField || '',
        tprField: p.tprField || '',
        seriesField: p.seriesField,
        pointOrderField: p.pointOrderField,
        seriesLabel: resolveI18n(p.seriesLabel, t),
        xScale: p.xScale,
        fprMin: p.fprMin,
        fprMax: p.fprMax,
        seriesName
      }),
    [rows, p.fprField, p.tprField, p.seriesField, p.pointOrderField, p.seriesLabel, p.xScale, p.fprMin, p.fprMax, seriesName, t]
  );
  const extras = useMemo(() => {
    const fields = tooltipFields(p.tooltipFields).filter(f => f.field);
    if (p.thresholdField && !fields.some(f => f.field === p.thresholdField)) {
      fields.unshift({ field: p.thresholdField, label: text.nativeCut, format: 'string' });
    }
    return fields;
  }, [p.tooltipFields, p.thresholdField, text.nativeCut]);
  const columns: TableColumn[] = [
    { key: 'series', label: text.seriesColumn, format: undefined },
    { key: 'fpr', label: 'FPR [0,1]', format: undefined },
    { key: 'tpr', label: 'TPR [0,1]', format: undefined },
    ...extras.map((f, i) => ({
      key: `extra${i}`,
      label: resolveI18n(f.label, t) || f.field,
      format: !f.format || f.format === 'string' ? undefined : f.format
    }))
  ];
  const tableRows = model.series.flatMap(s =>
    s.points.map(pt => ({
      series: tenantSeries ? tenantDisplay(s.key) : s.label,
      fpr: pt.fpr,
      tpr: pt.tpr,
      ...Object.fromEntries(extras.map((f, i) => [`extra${i}`, pt.source[f.field]]))
    }))
  );
  const displayed = model.series.map(s => ({
    ...s,
    points: s.points.filter(pt => pt.fpr >= model.min && pt.fpr <= model.max && (p.xScale !== 'log' || pt.fpr > 0))
  }));
  const currentPoint = (point: ActivePoint | null) =>
    point && displayed.some(s => s.key === point.key && s.points.some(pt => pt.source === point.point.source)) ? point : null;
  const activeHover = currentPoint(hover) || currentPoint(focused);
  const logTicks =
    p.xScale === 'log' && model.domainValid
      ? Array.from(
          new Set([
            model.min,
            ...Array.from(
              { length: Math.max(0, Math.floor(Math.log10(model.max)) - Math.ceil(Math.log10(model.min)) + 1) },
              (_, i) => 10 ** (Math.ceil(Math.log10(model.min)) + i)
            ),
            model.max
          ])
        )
      : undefined;
  // Configured ticks win (e.g. 0.1, 0.3, 0.5, 1, 2, 3 % on a log axis); otherwise decades / quarters of the range
  const configuredTicks = model.domainValid ? fprTicks(p.fprTicks, model.min, model.max, p.xScale === 'log') : undefined;
  const xTicks = configuredTicks || (p.xScale === 'log' ? logTicks : Array.from({ length: 5 }, (_, i) => model.min + ((model.max - model.min) * i) / 4));
  const notes = [text.note, text.zoom];
  if (model.omittedZero) notes.push(`${text.zero} ${model.omittedZero}`);
  if (model.unavailable) notes.push(`${text.unavailable} ${model.unavailable}`);
  if (truncated) notes.push(text.truncated);
  const configError = !p.fprField || !p.tprField ? text.missing : !model.domainValid ? text.domain : model.invalid ? `${text.invalid} ${model.invalid}` : null;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        minHeight: 0,
        boxSizing: 'border-box',
        background: theme.surface,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)',
        padding: 8
      }}
    >
      <ChartFrame
        theme={theme}
        title={title}
        subtitle={text.observed}
        loading={loading}
        error={error || configError}
        empty={!displayed.some(s => s.points.length)}
        emptyText={text.empty}
        legend={model.series.map((s, i) => ({ label: s.label, color: seriesColor(theme, i) }))}
        tableColumns={columns}
        tableRows={tableRows}
        truncatedNote={notes.join(' · ')}
      >
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart margin={{ top: 8, right: 26, bottom: 24, left: 10 }}>
              <CartesianGrid stroke={theme.grid} strokeWidth={MARKS.gridWidth} />
              <XAxis
                type="number"
                dataKey="fpr"
                domain={[model.min, model.max]}
                allowDataOverflow
                ticks={xTicks}
                scale={p.xScale === 'log' ? 'log' : 'linear'}
                tickFormatter={v => tickPercent(v)}
                stroke={theme.axis}
                tickLine={false}
                tick={{ fill: theme.ink.secondary, fontSize: MARKS.labelFontSize }}
                label={{
                  value: resolveI18n(p.fprAxisLabel, t) || 'FPR',
                  position: 'insideBottom',
                  offset: -14,
                  fill: theme.ink.secondary,
                  fontSize: MARKS.labelFontSize
                }}
              />
              <YAxis
                type="number"
                domain={[0, 1]}
                allowDataOverflow
                tickFormatter={v => formatPercent(v, 0)}
                stroke={theme.axis}
                tickLine={false}
                tick={{ fill: theme.ink.secondary, fontSize: MARKS.labelFontSize }}
                width={56}
                label={<YAxisTitle title={resolveI18n(p.tprAxisLabel, t) || 'TPR'} fill={theme.ink.secondary} />}
              />
              {displayed.map((s, i) => (
                <Line
                  key={s.key}
                  name={s.label}
                  data={s.points}
                  dataKey="tpr"
                  type={p.pointGeometry === 'stepAfter' || p.pointGeometry === 'stepBefore' ? p.pointGeometry : 'stepAfter'}
                  stroke={seriesColor(theme, i)}
                  strokeWidth={p.pointGeometry === 'stepAfter' || p.pointGeometry === 'stepBefore' ? MARKS.lineWidth : 0}
                  dot={(props: any) => (
                    <circle
                      key={props.index}
                      cx={props.cx}
                      cy={props.cy}
                      r={MARKS.dotRadius}
                      fill={seriesColor(theme, i)}
                      tabIndex={0}
                      role="img"
                      aria-label={`${s.label}: FPR ${formatPercent(props.payload.fpr, 3)}, TPR ${formatPercent(props.payload.tpr, 3)}`}
                      onMouseEnter={() => setHover({ key: s.key, label: s.label, point: props.payload })}
                      onMouseLeave={() => setHover(null)}
                      aria-describedby={activeHover?.key === s.key && activeHover.point.source === props.payload.source ? tooltipId : undefined}
                      onFocus={() => setFocused({ key: s.key, label: s.label, point: props.payload })}
                      onBlur={() => setFocused(null)}
                      onKeyDown={event => {
                        if (event.key === 'Escape') {
                          setFocused(null);
                          setHover(null);
                        }
                      }}
                    />
                  )}
                  activeDot={false}
                  isAnimationActive={false}
                  connectNulls={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
          {activeHover && (
            <div
              id={tooltipId}
              role="tooltip"
              style={{
                ...tooltipStyle(theme),
                position: 'absolute',
                top: 8,
                right: 8,
                zIndex: 1,
                pointerEvents: 'none',
                maxWidth: 'calc(100% - 16px)',
                overflowWrap: 'anywhere'
              }}
            >
              <div>{activeHover.label}</div>
              <div>
                FPR {tickPercent(activeHover.point.fpr)} · TPR {formatPercent(activeHover.point.tpr, 3)}
              </div>
              {extras.map((f, i) => (
                <div key={i}>
                  {resolveI18n(f.label, t) || f.field}:{' '}
                  {f.format === 'string' || !f.format
                    ? String(activeHover.point.source[f.field] ?? '—')
                    : applyFormat(activeHover.point.source[f.field], f.format)}
                </div>
              ))}
            </div>
          )}
        </div>
      </ChartFrame>
    </div>
  );
};
