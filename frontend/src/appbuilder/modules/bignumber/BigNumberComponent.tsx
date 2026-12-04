import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { getAuthHeaders, getBackendUrl } from '../../utils/backend';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { ChartFrame, MARKS, applyFormat, formatDateTime, formatDelta, formatNumber, seriesColor, toDate, toNumber, tooltipStyle, useVizTheme } from '../../viz';
import { serverError } from '../../utils/serverError';
import { aggregate } from '../../utils/aggregate';
import { usePagePresentation } from '../../utils/usePagePresentation';
import { inheritFormat } from '../../utils/formatProfiles';
import { sqlForVars, datasetFetch } from '../../utils/registeredQuery';
import { formatBySpec, parseFormatSpec } from '../../viz/seriesFormat';

/**
 * Key-figure tile with a hero number in proportional figures, a comparison delta whose colour is always backed by arrow
 * and text, and an optional sparkline trend without a legend. There is only one scale; a second value would be a second
 * chart.
 */

const SPARK_POINTS = 12;
const SPARK_HEIGHT = 48;

const SAMPLE_ROWS = [
  { timestamp: '2026-01-01', value: 8120 },
  { timestamp: '2026-02-01', value: 8460 },
  { timestamp: '2026-03-01', value: 8310 },
  { timestamp: '2026-04-01', value: 9020 },
  { timestamp: '2026-05-01', value: 9740 },
  { timestamp: '2026-06-01', value: 10480 }
];

const asBool = (value: any, fallback: boolean): boolean => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() === 'true';
};

/** Width of the drawing area - for the sparkline and the hit areas. */
const useElementWidth = (): [React.RefObject<HTMLDivElement>, number] => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth);
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
};

export const BigNumberComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const presentation = usePagePresentation();
  const local = component.properties || {};
  const props = inheritFormat(local, presentation.formatProfiles || {});
  const shared = local.formatProfileId ? presentation.formatProfiles?.[local.formatProfileId] : null;
  const formatError =
    !presentation.presentationLoading && local.formatProfileId && (!shared || shared.format !== 'number')
      ? t('profiles.numericRequired', { defaultValue: 'Choose an available numeric field format.' })
      : null;

  const format = String(props.format || 'compact');
  const decimals = Number.isFinite(Number(props.decimals)) && String(props.decimals).trim() !== '' ? Math.max(0, Math.min(8, Number(props.decimals))) : 1;
  const numberFormat = useMemo(() => {
    if (!props.numberLocale || !['number', 'integer', 'decimal'].includes(format)) return { formatter: null, error: null };
    try {
      return {
        formatter: new Intl.NumberFormat(props.numberLocale, {
          minimumFractionDigits: format === 'integer' ? 0 : decimals,
          maximumFractionDigits: format === 'integer' ? 0 : decimals
        }),
        error: null
      };
    } catch {
      return { formatter: null, error: t('profiles.invalidLocale', { defaultValue: 'The number locale is invalid.' }) };
    }
  }, [props.numberLocale, format, decimals, t]);
  const valueField = String(props.valueField || '');
  const agg = String(props.agg || 'first');
  const compareField = String(props.compareField || '');
  const trendField = String(props.trendField || '');
  const timeField = String(props.timeField || '');
  const invertDelta = asBool(props.invertDelta, false);
  const showSparkline = asBool(props.showSparkline, true);

  // Preferred path: a named page query. Otherwise dataset + own SQL.
  const pageQuery = usePageQuery(props.queryName || null);
  const [ownRows, setOwnRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);

  const loadData = useCallback(
    async (force?: boolean) => {
      if (pageQuery.exists) {
        setError(null);
        return;
      }
      const datasetId = (component as any).dataset;
      const query = props.query;
      if (!datasetId || !query) {
        setOwnRows([]);
        setError(null);
        return;
      }
      const listenSource = String(props.listenTo || 'capiscoSelectedRow');
      const selectedRow = (window as any)[listenSource] || null;
      const resolved = sqlForVars(String(query), selectedRow);
      if (!force && resolved === lastQueryRef.current) return;
      lastQueryRef.current = resolved;
      try {
        setLoading(true);
        setError(null);
        const limit = parseInt(String(props.dataLimit || '1000'), 10);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: resolved, limit: Number.isNaN(limit) ? 1000 : limit }),
          credentials: 'include'
        });
        if (!resp.ok) throw await serverError(resp);
        const result = await resp.json();
        setOwnRows(Array.isArray(result.rows) ? result.rows : []);
      } catch (err) {
        setError(t('widget.metricLoadFailed', { defaultValue: 'The measure could not be loaded: ' }) + (err instanceof Error ? err.message : String(err)));
        setOwnRows([]);
      } finally {
        setLoading(false);
      }
    },
    [pageQuery.exists, props.query, props.dataLimit, props.listenTo, (component as any).dataset]
  );

  useEffect(() => {
    void loadData(true);
  }, [loadData]);

  useEffect(() => {
    const onSelection = () => void loadData(false);
    const onForced = () => void loadData(true);
    document.addEventListener('row-selected', onSelection);
    document.addEventListener('appbuilder-filters-changed', onForced);
    document.addEventListener('appbuilder-data-changed', onForced);
    return () => {
      document.removeEventListener('row-selected', onSelection);
      document.removeEventListener('appbuilder-filters-changed', onForced);
      document.removeEventListener('appbuilder-data-changed', onForced);
    };
  }, [loadData]);

  const sourceRows = pageQuery.exists ? pageQuery.data : ownRows;
  const isSample = sourceRows.length === 0 && editMode;
  const rows = isSample ? SAMPLE_ROWS : sourceRows;
  const effValueField = isSample ? 'value' : valueField;
  const effTrendField = isSample ? 'value' : trendField;
  const effTimeField = isSample ? 'timestamp' : timeField;

  // Trend: sorted by time, limited to the last 12 points.
  // pointCount = trend points after grouping by time (e.g. one point per month for several tenants).
  const { series, pointCount } = useMemo(() => {
    if (!effTrendField) return { series: [] as { label: string; value: number }[], pointCount: 0 };
    // With a time column and an aggregation (sum, avg, ratio ...) the rows of one point in time are combined first
    // (e.g. one row per tenant and month): a share is the ratio of the sums, never one row's share.
    const grouped =
      effTimeField && agg !== 'first'
        ? Array.from(
            rows
              .reduce((m: Map<string, any[]>, r: any) => {
                const key = String(r?.[effTimeField] ?? '');
                m.set(key, [...(m.get(key) || []), r]);
                return m;
              }, new Map<string, any[]>())
              .entries()
          ).map(([key, group]) => ({
            [effTimeField]: group[0]?.[effTimeField] ?? key,
            [effTrendField]: aggregate(group, effTrendField, agg, props.trendDenominatorField || props.denominatorField)
          }))
        : rows;
    const points = grouped
      .map(r => {
        const value = toNumber(r?.[effTrendField]);
        if (value === null) return null;
        const raw = effTimeField ? r?.[effTimeField] : null;
        const date = toDate(raw);
        return { raw, date, label: date ? formatDateTime(date, 'date') : String(raw ?? ''), value };
      })
      .filter((p): p is { raw: any; date: Date | null; label: string; value: number } => p !== null);
    if (effTimeField) {
      points.sort((a, b) => {
        if (a.date && b.date) return a.date.getTime() - b.date.getTime();
        return String(a.raw).localeCompare(String(b.raw));
      });
    }
    const tail = points.slice(-SPARK_POINTS);
    return { series: tail.map((p, i) => ({ label: p.label || `#${i + 1}`, value: p.value })), pointCount: points.length };
  }, [rows, effTrendField, effTimeField, agg, props.denominatorField, props.trendDenominatorField]);

  // Truncated only when there are more (grouped) points than shown - not when several rows form one point.
  const truncatedNote =
    effTrendField && pointCount > series.length && series.length > 0
      ? t('widget.bignumber.historyCapped', {
          defaultValue: 'History truncated to the last {{shown}} of {{all}} points.',
          shown: series.length,
          all: pointCount
        })
      : undefined;

  // Value: aggregate/field of the query, otherwise a literal, otherwise the
  // last trend point.
  const value = useMemo<number | null>(() => {
    if (effValueField && rows.length > 0) {
      return agg === 'first' ? toNumber(rows[0]?.[effValueField]) : aggregate(rows, effValueField, agg, props.denominatorField);
    }
    const literal = toNumber(resolveAll(props.value, rows[0] || null));
    if (literal !== null) return literal;
    return series.length > 0 ? series[series.length - 1].value : null;
  }, [effValueField, rows, agg, props.value, series]);

  // Comparison: its own field or the previous period from the trend.
  const compare = useMemo<number | null>(() => {
    // aggregated like the value (several rows, e.g. one per tenant); a ratio divides by compareDenominatorField
    if (compareField && rows.length > 0) {
      return agg === 'first' ? toNumber(rows[0]?.[compareField]) : aggregate(rows, compareField, agg, props.compareDenominatorField || props.denominatorField);
    }
    if (series.length >= 2) return series[series.length - 2].value;
    return null;
  }, [compareField, rows, series, agg, props.compareDenominatorField, props.denominatorField]);

  const absDelta = value !== null && compare !== null ? value - compare : null;
  const relDelta = absDelta !== null && compare !== null && compare !== 0 ? absDelta / Math.abs(compare) : null;
  const rising = absDelta !== null && absDelta > 0;
  const flat = absDelta !== null && Math.abs(absDelta) < 1e-12;
  // Directional colour: up is good, unless invertDelta says the opposite.
  const deltaColor = flat ? theme.ink.secondary : rising !== invertDelta ? theme.status.good : theme.status.critical;
  const DeltaIcon = flat ? ArrowRight : rising ? ArrowUpRight : ArrowDownRight;

  const label =
    resolveAll(resolveI18n(props.label || component.content, t), rows[0] || null) || (editMode ? t('widget.measure', { defaultValue: 'Measure' }) : '');
  const unit = resolveAll(resolveI18n(props.unit, t), rows[0] || null);
  const compareLabel = resolveAll(resolveI18n(props.compareLabel, t), rows[0] || null) || t('widget.vsPreviousPeriod', { defaultValue: 'vs. previous period' });

  // a duration (widget editor) or currency format text of the chart vocabulary: 850 ms, 1.2 s, EUR 1,284.00
  const specText = /^(duration|currency):/.test(format) ? parseFormatSpec(format) : null;
  const heroText =
    value === null
      ? '-'
      : specText
        ? formatBySpec(value, specText, () => applyFormat(value, 'number', decimals))
        : numberFormat.formatter
          ? numberFormat.formatter.format(value)
          : applyFormat(value, format, decimals);

  const [plotRef, plotWidth] = useElementWidth();
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[] } | null>(null);

  // Table twin: the trend values, otherwise value/comparison/delta.
  const tableColumns =
    series.length > 0
      ? [
          { key: 'label', label: t('widget.pointInTime', { defaultValue: 'Point in time' }), align: 'left' as const },
          { key: 'value', label: t('widget.value', { defaultValue: 'Value' }), format }
        ]
      : [
          { key: 'label', label: t('widget.measure', { defaultValue: 'Measure' }), align: 'left' as const },
          { key: 'value', label: t('widget.value', { defaultValue: 'Value' }), format }
        ];
  const tableRows =
    series.length > 0
      ? series
      : [
          { label: label || t('widget.value', { defaultValue: 'Value' }), value },
          ...(compare !== null ? [{ label: t('widget.comparison', { defaultValue: 'Comparison' }), value: compare }] : []),
          ...(absDelta !== null ? [{ label: 'Delta', value: absDelta }] : [])
        ];

  const spark = useMemo(() => {
    if (!showSparkline || series.length < 2 || plotWidth <= 0) return null;
    const pad = MARKS.dotRadius + 3;
    const w = Math.max(plotWidth, 40);
    const h = SPARK_HEIGHT;
    const values = series.map(p => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || Math.abs(max) || 1;
    const step = series.length > 1 ? (w - pad * 2) / (series.length - 1) : 0;
    const points = series.map((p, i) => ({
      ...p,
      x: pad + i * step,
      y: pad + (1 - (p.value - min) / span) * (h - pad * 2)
    }));
    return { w, h, points, path: points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ') };
  }, [showSparkline, series, plotWidth]);

  const currentColor = seriesColor(theme, 0);
  const valueSize = props.valueSize === 'sm' || props.valueSize === 'md' || props.valueSize === 'lg' || props.valueSize === 'custom' ? props.valueSize : 'md';
  const customFontSizePx = valueSize === 'custom' && Number(props.fontSizePx) > 0 ? Math.max(14, Math.min(96, Math.round(Number(props.fontSizePx)))) : null;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        background: theme.surface,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)',
        padding: '10px 12px'
      }}
    >
      <ChartFrame
        theme={theme}
        title={label}
        subtitle={resolveI18n(props.description, t) || undefined}
        loading={loading || pageQuery.loading || (!!local.formatProfileId && presentation.presentationLoading)}
        error={formatError || numberFormat.error || (pageQuery.exists ? pageQuery.error : error)}
        empty={value === null && series.length === 0}
        emptyText={t('widget.noData', { defaultValue: 'No data' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={truncatedNote}
        compactTableToggle
      >
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, justifyContent: spark ? 'flex-start' : 'flex-end' }}>
          <div
            style={{ display: 'flex', alignItems: 'baseline', gap: 8, minHeight: MARKS.hitTarget, cursor: 'default' }}
            onMouseMove={e =>
              setTip({
                x: e.clientX,
                y: e.clientY,
                lines: [
                  `${label || t('widget.value', { defaultValue: 'Value' })}: ` +
                    `${value === null ? '-' : formatNumber(value, Number.isInteger(value) ? 0 : 2)}${unit ? ' ' + unit : ''}`,
                  ...(compare !== null
                    ? [
                        t('widget.comparisonColon', {
                          defaultValue: 'Comparison: {{value}}',
                          value: formatNumber(compare, Number.isInteger(compare) ? 0 : 2)
                        })
                      ]
                    : [])
                ]
              })
            }
            onMouseLeave={() => setTip(null)}
          >
            {/* Hero number: proportional digits, same system sans as everywhere */}
            <span
              className={`apb-bignumber-value apb-bignumber-value--${valueSize}`}
              style={
                {
                  ...(customFontSizePx ? { '--apb-bignumber-font-size': `${customFontSizePx}px` } : {}),
                  lineHeight: 1.05,
                  fontWeight: 600,
                  letterSpacing: '-0.015em',
                  color: theme.ink.primary,
                  fontVariantNumeric: 'normal',
                  fontFamily: MARKS.fontFamily
                } as React.CSSProperties
              }
            >
              {heroText}
            </span>
            {unit && <span style={{ fontSize: '14px', color: theme.ink.secondary }}>{unit}</span>}
          </div>

          {absDelta !== null &&
            (() => {
              const absDecimals = Number.isInteger(absDelta) ? 0 : 2;
              const cleanAbsDelta = Math.abs(absDelta) < (absDecimals === 2 ? 0.005 : 1e-12) ? 0 : absDelta;
              const absDeltaStr = formatDelta(cleanAbsDelta, absDecimals, false).replace(/^[+-]0(?:\.0+)?$/, '0');
              return (
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    columnGap: 5,
                    rowGap: 2,
                    marginTop: 6,
                    fontSize: '12px',
                    lineHeight: 1.3,
                    color: deltaColor,
                    minHeight: 20
                  }}
                  title={t('widget.bignumber.compareValue', {
                    defaultValue: 'Comparison value {{value}}',
                    value: formatNumber(compare, Number.isInteger(compare as number) ? 0 : 2)
                  })}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, whiteSpace: 'nowrap', fontWeight: 500 }}>
                    <DeltaIcon size={13} />
                    {relDelta !== null ? formatDelta(relDelta, 1) : absDeltaStr}
                  </span>
                  <span style={{ color: theme.ink.muted, fontSize: '11px' }}>
                    {relDelta !== null && cleanAbsDelta !== 0 ? `(${absDeltaStr}) ` : ''}
                    {compareLabel}
                  </span>
                </div>
              );
            })()}

          {spark && (
            <div ref={plotRef} style={{ flex: 1, minHeight: 0, marginTop: 8 }}>
              <svg
                width={spark.w}
                height={spark.h}
                role="img"
                aria-label={t('widget.bignumber.history', { defaultValue: 'History' })}
                style={{ display: 'block', overflow: 'visible' }}
              >
                {/* The trend steps back as context, only the current point carries the series colour */}
                <path d={spark.path} fill="none" stroke={theme.deemphasis} strokeWidth={MARKS.lineWidth} strokeLinejoin="round" strokeLinecap="round" />
                {spark.points.map((p, i) => {
                  const isLast = i === spark.points.length - 1;
                  return (
                    <g key={i}>
                      {isLast && <circle cx={p.x} cy={p.y} r={MARKS.dotRadius} fill={currentColor} stroke={theme.surface} strokeWidth={2} />}
                      {/* Hit area at least 24px, so that every point has a tooltip */}
                      <rect
                        x={p.x - MARKS.hitTarget / 2}
                        y={0}
                        width={MARKS.hitTarget}
                        height={spark.h}
                        fill="transparent"
                        onMouseMove={e => setTip({ x: e.clientX, y: e.clientY, lines: [p.label, formatNumber(p.value, Number.isInteger(p.value) ? 0 : 2)] })}
                        onMouseLeave={() => setTip(null)}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
          {!spark && <div ref={plotRef} style={{ width: '100%', height: 0, overflow: 'hidden' }} />}
        </div>
      </ChartFrame>

      {tip && (
        <div style={{ ...tooltipStyle(theme), position: 'fixed', left: tip.x + 12, top: tip.y + 12, pointerEvents: 'none', zIndex: 60 }}>
          {tip.lines.map((line, i) => (
            <div key={i} style={{ color: i === 0 ? theme.ink.primary : theme.ink.secondary }}>
              {line}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default BigNumberComponent;
