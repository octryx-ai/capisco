import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TFunc } from '../../../utils/translateFunction';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { getAuthHeaders, getBackendUrl } from '../../utils/backend';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import {
  ChartFrame,
  MARKS,
  applyFormat,
  axisTick,
  formatNumber,
  formatPercent,
  sequentialStep,
  seriesColor,
  toNumber,
  tooltipStyle,
  useVizTheme
} from '../../viz';
import { serverError } from '../../utils/serverError';
import { sqlForVars, datasetFetch } from '../../utils/registeredQuery';

/**
 * Gauge: one value against a limit with an optional target marker; the fill carries the threshold status colour (always
 * with the status word beside it) on a lighter step of the same ramp. The centre is a hero number in proportional
 * figures, and the target is a labelled marker on the ring, not a second scale.
 */

type StatusKey = 'good' | 'warning' | 'serious' | 'critical';

const STATUS_KEYS: StatusKey[] = ['good', 'warning', 'serious', 'critical'];

/**
 * The status word the user reads. A function rather than a record: a record is
 * built once at import and would keep whichever language happened to be loaded
 * first.
 */
const statusWordOf = (status: StatusKey, t: TFunc): string =>
  ({
    good: t('widget.gauge.statusGood', { defaultValue: 'Good' }),
    warning: t('widget.gauge.statusWarning', { defaultValue: 'Warning' }),
    serious: t('widget.gauge.statusSerious', { defaultValue: 'Serious' }),
    critical: t('widget.gauge.statusCritical', { defaultValue: 'Critical' })
  })[status];

interface Threshold {
  max: number;
  status: StatusKey;
  label?: string;
}

const useElementSize = (): [React.RefObject<HTMLDivElement>, { width: number; height: number }] => {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
};

export const GaugeComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const props = component.properties || {};

  const format = String(props.format || 'decimal');
  const decimals = Number.isFinite(Number(props.decimals)) && String(props.decimals).trim() !== '' ? Math.max(0, Math.min(6, Number(props.decimals))) : 0;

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
        setError(t('widget.gaugeLoadFailed', { defaultValue: 'The dial data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err)));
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

  const rows = pageQuery.exists ? pageQuery.data : ownRows;
  const row = rows.length > 0 ? rows[0] : null;

  // Sample numbers only in the editor, and marked there (see truncatedNote below).
  let usedSample = false;
  const pick = (field: string, literal: any, sample: number | null): number | null => {
    if (field && row && row[field] !== undefined && row[field] !== null) return toNumber(row[field]);
    const fromLiteral = toNumber(resolveAll(literal, row));
    if (fromLiteral !== null) return fromLiteral;
    if (!row && editMode && sample !== null) {
      usedSample = true;
      return sample;
    }
    return null;
  };

  const value = pick(String(props.valueField || ''), props.value, 68);
  const valueIsSample = usedSample;
  const max = pick(String(props.maxField || ''), props.max, 100) ?? 100;
  const target = pick(String(props.targetField || ''), props.target, 80);

  const legendLine = !['false', 'off'].includes(String(props.legendLine ?? ''));
  const thresholds = useMemo<{ list: Threshold[]; error: string | null }>(() => {
    const raw = String(props.thresholds || '').trim();
    if (!raw) return { list: [], error: null };
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error(t('widget.expectedList', { defaultValue: 'A list is expected' }));
      const list = parsed
        .map((d: any) => ({
          max: Number(d?.max),
          status: String(d?.status || 'good') as StatusKey,
          label: d?.label ? String(d.label) : undefined
        }))
        .filter(d => Number.isFinite(d.max) && STATUS_KEYS.includes(d.status))
        .sort((a, b) => a.max - b.max);
      return { list, error: null };
    } catch (e) {
      return {
        list: [],
        error: t('widget.gauge.thresholdJsonInvalid', { defaultValue: 'The threshold JSON is not valid: ' }) + (e instanceof Error ? e.message : String(e))
      };
    }
  }, [props.thresholds]);

  const fraction = value !== null && max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const targetFraction = target !== null && max > 0 ? Math.max(0, Math.min(1, target / max)) : null;

  // The thresholds are in percent of the limit - the fill carries the severity.
  const hit = thresholds.list.find(th => fraction * 100 <= th.max) ?? thresholds.list[thresholds.list.length - 1];
  const statusKey = hit ? hit.status : null;
  const statusWord = hit ? hit.label || statusWordOf(hit.status, t) : null;
  const fillColor = statusKey ? theme.status[statusKey] : seriesColor(theme, 0);
  // Track: a lighter step of the SAME ramp, not grey
  const trackColor = sequentialStep(theme, 0.08);

  const label = resolveAll(resolveI18n(props.label || component.content, t), row) || (editMode ? t('widget.gauge.title', { defaultValue: 'Dial' }) : '');
  const unit = resolveAll(resolveI18n(props.unit, t), row);

  const [plotRef, plotSize] = useElementSize();
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[] } | null>(null);

  const geo = useMemo(() => {
    const pad = 16;
    const width = Math.max(140, plotSize.width || 220);
    const availableH = Math.max(90, (plotSize.height || 160) - 26);
    const radius = Math.max(48, Math.min((width - pad * 2) / 2, availableH - pad));
    const thickness = Math.max(10, Math.min(22, Math.round(radius * 0.2)));
    const cx = width / 2;
    const cy = pad + radius;
    const height = cy + pad;
    const arcLength = Math.PI * radius;
    const point = (f: number, r: number) => {
      const a = Math.PI * (1 - Math.max(0, Math.min(1, f)));
      return { x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) };
    };
    return { pad, width, height, radius, thickness, cx, cy, arcLength, point };
  }, [plotSize.width, plotSize.height]);

  const [left, right, cy, r] = [geo.cx - geo.radius, geo.cx + geo.radius, geo.cy, geo.radius].map(n => n.toFixed(2));
  const arcPath = `M ${left} ${cy} A ${r} ${r} 0 0 1 ${right} ${cy}`;
  const heroSize = Math.max(48, Math.min(64, Math.round(geo.radius * 0.55)));
  const valueText = value === null ? '-' : applyFormat(value, format, decimals);

  const tipLines = [
    label || t('widget.value', { defaultValue: 'Value' }),
    t('widget.valueColon', {
      defaultValue: 'Value: {{value}}',
      value: (value === null ? '-' : formatNumber(value, Number.isInteger(value) ? 0 : 2)) + (unit ? ' ' + unit : '')
    }),
    t('widget.gauge.limitColon', {
      defaultValue: 'Limit: {{value}}',
      value: formatNumber(max, Number.isInteger(max) ? 0 : 2)
    }),
    ...(target !== null
      ? [
          t('widget.gauge.targetColon', {
            defaultValue: 'Target: {{value}}',
            value: formatNumber(target, Number.isInteger(target) ? 0 : 2)
          })
        ]
      : []),
    t('widget.gauge.utilisationColon', { defaultValue: 'Utilisation: {{value}}', value: formatPercent(fraction, 1) }),
    ...(statusWord ? [t('widget.gauge.statusColon', { defaultValue: 'Status: {{value}}', value: statusWord })] : [])
  ];

  const tableColumns = [
    { key: 'metric', label: t('widget.gauge.quantity', { defaultValue: 'Quantity' }), align: 'left' as const },
    { key: 'value', label: t('widget.value', { defaultValue: 'Value' }), format },
    { key: 'note', label: t('widget.note', { defaultValue: 'Note' }), align: 'left' as const }
  ];
  const tableRows = [
    {
      metric: t('widget.value', { defaultValue: 'Value' }),
      value,
      note: statusWord ? t('widget.gauge.statusOf', { defaultValue: 'Status {{value}}', value: statusWord }) : ''
    },
    {
      metric: t('widget.gauge.limit', { defaultValue: 'Limit' }),
      value: max,
      note: t('widget.gauge.endOfScale', { defaultValue: 'End of the scale' })
    },
    ...(target !== null
      ? [
          {
            metric: t('widget.gauge.target', { defaultValue: 'Target' }),
            value: target,
            note:
              value !== null
                ? value >= target
                  ? t('widget.gauge.reached', { defaultValue: 'reached' })
                  : t('widget.gauge.notReached', { defaultValue: 'not reached' })
                : ''
          }
        ]
      : [])
  ];

  // Target marker: across the ring width, with a direct label outside
  const targetMark =
    targetFraction === null
      ? null
      : {
          inner: geo.point(targetFraction, geo.radius - geo.thickness / 2 - 3),
          outer: geo.point(targetFraction, geo.radius + geo.thickness / 2 + 3),
          labelAt: geo.point(targetFraction, geo.radius + geo.thickness / 2 + 8),
          anchor: (targetFraction < 0.45 ? 'start' : targetFraction > 0.55 ? 'end' : 'middle') as 'start' | 'end' | 'middle'
        };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        background: theme.surface,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)',
        padding: 12
      }}
    >
      <ChartFrame
        theme={theme}
        title={label}
        subtitle={resolveI18n(props.description, t) || undefined}
        loading={loading || pageQuery.loading}
        error={thresholds.error || (pageQuery.exists ? pageQuery.error : error)}
        empty={value === null}
        emptyText={t('widget.noData', { defaultValue: 'No data' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={valueIsSample ? t('widget.sampleData', { defaultValue: 'Sample data (editor mode)' }) : undefined}
      >
        <div ref={plotRef} style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, alignItems: 'center' }}>
          <svg
            width={geo.width}
            height={geo.height}
            viewBox={`0 0 ${geo.width} ${geo.height}`}
            role="img"
            aria-label={t('widget.gauge.ariaLabel', {
              defaultValue: '{{label}}: {{value}} of {{max}}',
              label,
              value: valueText,
              max: axisTick(max)
            })}
            style={{ display: 'block', overflow: 'visible', flex: '0 0 auto' }}
            onMouseMove={e => setTip({ x: e.clientX, y: e.clientY, lines: tipLines })}
            onMouseLeave={() => setTip(null)}
          >
            {/* Track */}
            <path d={arcPath} fill="none" stroke={trackColor} strokeWidth={geo.thickness} strokeLinecap="butt" />
            {/* Fill - carries the severity */}
            {fraction > 0 && (
              <path
                d={arcPath}
                fill="none"
                stroke={fillColor}
                strokeWidth={geo.thickness}
                strokeLinecap={fraction > 0.02 ? 'round' : 'butt'}
                strokeDasharray={`${(geo.arcLength * fraction).toFixed(2)} ${geo.arcLength.toFixed(2)}`}
              />
            )}

            {targetMark && (
              <g>
                <line
                  x1={targetMark.inner.x}
                  y1={targetMark.inner.y}
                  x2={targetMark.outer.x}
                  y2={targetMark.outer.y}
                  stroke={theme.ink.secondary}
                  strokeWidth={2}
                />
                <text
                  x={targetMark.labelAt.x}
                  y={targetMark.labelAt.y - 4}
                  textAnchor={targetMark.anchor}
                  style={{ fontFamily: MARKS.fontFamily, fontSize: MARKS.labelFontSize, fill: theme.ink.secondary }}
                >
                  {t('widget.gauge.targetOf', { defaultValue: 'Target {{value}}', value: axisTick(target) })}
                </text>
              </g>
            )}

            {/* Scale ends */}
            <text
              x={geo.cx - geo.radius}
              y={geo.cy + 14}
              textAnchor="middle"
              style={{ fontFamily: MARKS.fontFamily, fontSize: MARKS.axisFontSize, fill: theme.ink.muted, fontVariantNumeric: 'tabular-nums' }}
            >
              0
            </text>
            <text
              x={geo.cx + geo.radius}
              y={geo.cy + 14}
              textAnchor="middle"
              style={{ fontFamily: MARKS.fontFamily, fontSize: MARKS.axisFontSize, fill: theme.ink.muted, fontVariantNumeric: 'tabular-nums' }}
            >
              {axisTick(max)}
            </text>

            {/* Hero number: proportional digits, text never carries the series colour */}
            <text
              x={geo.cx}
              y={geo.cy - 6}
              textAnchor="middle"
              style={{
                fontFamily: MARKS.fontFamily,
                fontSize: heroSize,
                fontWeight: 600,
                fill: theme.ink.primary,
                fontVariantNumeric: 'normal',
                letterSpacing: '-0.015em'
              }}
            >
              {valueText}
            </text>
            {unit && (
              <text x={geo.cx} y={geo.cy + 12} textAnchor="middle" style={{ fontFamily: MARKS.fontFamily, fontSize: '12px', fill: theme.ink.secondary }}>
                {unit}
              </text>
            )}
          </svg>

          {/* Status never as colour alone: marker plus word (legendLine 'false' leaves it to the tooltip) */}
          {legendLine && <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              marginTop: 6,
              fontSize: '11px',
              color: theme.ink.secondary,
              minHeight: MARKS.hitTarget
            }}
          >
            {statusWord && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 10, height: 10, borderRadius: 'var(--apb-radius-sm)', background: fillColor, flex: '0 0 auto' }} />
                {statusWord}
              </span>
            )}
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
              {t('widget.gauge.utilisationOf', { defaultValue: 'Utilisation {{value}}', value: formatPercent(fraction, 0) })}
            </span>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{t('widget.gauge.limitOf', { defaultValue: 'Limit {{value}}', value: axisTick(max) })}</span>
          </div>}
        </div>
      </ChartFrame>

      {tip && (
        <div style={{ ...tooltipStyle(theme), position: 'fixed', left: tip.x + 12, top: tip.y + 12, pointerEvents: 'none', zIndex: 60 }}>
          {tip.lines.map((line, i) => (
            <div key={i} style={{ color: i === 0 ? theme.ink.primary : theme.ink.secondary, fontWeight: i === 0 ? 600 : 400 }}>
              {line}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default GaugeComponent;
