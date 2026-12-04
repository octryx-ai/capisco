import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LineChart, Line, ResponsiveContainer } from 'recharts';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { usePageQuery } from '../../hooks/usePageData';
import { resolveI18n, resolveAllSql } from '../../utils/textResolve';
import { useVizTheme, MARKS, seriesColor, formatCompact, toNumber, toDate } from '../../viz';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { uiLocale } from '../../../utils/intlLocale';

/**
 * Sparkline: a miniature line without axes for the trend of ONE key figure (recharts LineChart, a compact
 * height of about 48px). Deliberately WITHOUT ChartFrame: a sparkline is a word-sized graphic beside a
 * figure, not a chart in its own right - a legend, subtitle and table twin would have neither room nor
 * purpose here.
 */

const CHART_HEIGHT = 48;

/** Sample data in the editor: a slightly rising series with noise. */
const SAMPLE_DATA = (() => {
  const rows: any[] = [];
  let seed = 41;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  let value = 120;
  for (let i = 0; i < 24; i += 1) {
    value = Math.max(40, value + (rnd() - 0.42) * 30);
    rows.push({ t: i + 1, value: Math.round(value) });
  }
  return rows;
})();


export const SparklineComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const props = component.properties || {};

  const xField = props.xField || '';
  const label = resolveI18n(props.label || '', t);
  const showValue = props.showValue !== 'false';
  const trendColor = props.trendColor === 'true';
  const dataLimit = Math.max(2, parseInt(props.dataLimit || '500', 10) || 500);

  const { rows, loading, error } = useWidgetRows(component, editMode, SAMPLE_DATA);
  const valueField = props.valueField || 'value';

  // ---------------------------------------------------------------- Preparation
  const prepared = useMemo(() => {
    let source = rows;

    // Optional sorting by xField: numeric before date before text
    if (xField) {
      const keyed = rows
        .filter((r) => r?.[xField] !== null && r?.[xField] !== undefined)
        .map((r) => ({ r, raw: r[xField] }));
      const allNumeric = keyed.length > 0 && keyed.every((e) => toNumber(e.raw) !== null);
      const allDates = !allNumeric && keyed.length > 0 && keyed.every((e) => toDate(e.raw) !== null);
      const sorted = [...keyed].sort((a, b) => {
        if (allNumeric) return (toNumber(a.raw) as number) - (toNumber(b.raw) as number);
        if (allDates) return (toDate(a.raw) as Date).getTime() - (toDate(b.raw) as Date).getTime();
        return String(a.raw).localeCompare(String(b.raw), uiLocale());
      });
      source = sorted.map((e) => e.r);
    }

    const values: number[] = [];
    source.forEach((r) => {
      const v = toNumber(r?.[valueField]);
      if (v !== null) values.push(v);
    });

    // Truncation by thinning evenly - the LAST point is always preserved, it
    // is the "current value"
    let shown = values;
    if (values.length > dataLimit) {
      const stride = Math.ceil(values.length / dataLimit);
      shown = values.filter((_v, i) => i % stride === 0 || i === values.length - 1);
    }

    const first = shown.length > 0 ? shown[0] : null;
    const last = shown.length > 0 ? shown[shown.length - 1] : null;
    return { points: shown.map((v) => ({ v })), first, last };
  }, [rows, valueField, xField, dataLimit]);

  // Rising counts as good, falling as critical (last point against first)
  const lineColor =
    trendColor && prepared.first !== null && prepared.last !== null
      ? prepared.last >= prepared.first
        ? theme.status.good
        : theme.status.critical
      : seriesColor(theme, 0);

  const hasData = prepared.points.length >= 2;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        padding: 8,
        boxSizing: 'border-box',
        background: theme.surface,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        fontFamily: MARKS.fontFamily,
        // While reloading, hold the previous state and only dim it
        opacity: loading ? 0.55 : 1,
        transition: 'opacity 120ms linear'
      }}
    >
      <div style={{ flex: 1, minWidth: 0, height: CHART_HEIGHT }}>
        {error ? (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', fontSize: '11px', color: theme.status.critical }}>
            {error}
          </div>
        ) : hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={prepared.points} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
              <Line
                type="monotone"
                dataKey="v"
                stroke={lineColor}
                strokeWidth={MARKS.lineWidth}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', fontSize: '11px', color: theme.ink.muted }}>
            {loading ? t('widget.loading', { defaultValue: 'Loading…' }) : t('widget.noData', { defaultValue: 'No data' })}
          </div>
        )}
      </div>

      {(label || (showValue && prepared.last !== null)) && (
        <div style={{ flex: '0 0 auto', textAlign: 'right' }}>
          {label && (
            <div style={{ fontSize: '11px', color: theme.ink.secondary, lineHeight: 1.3 }}>{label}</div>
          )}
          {showValue && prepared.last !== null && (
            // A single value: proportional figures (no tabularNums)
            <div style={{ fontSize: '18px', fontWeight: 600, color: theme.ink.primary, lineHeight: 1.2 }}>
              {formatCompact(prepared.last)}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Data path: a named page query takes precedence, otherwise dataset + own SQL.
 * Reacts to row selection, filter changes and data changes.
 */
const useWidgetRows = (component: any, editMode: boolean, sample: any[]) => {
  const { t } = useTranslation();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);
  const pageQuery = usePageQuery(component.properties?.queryName);

  const load = useCallback(
    async (force?: boolean) => {
      if (pageQuery.exists) {
        setError(null);
        return;
      }
      const datasetId = component.dataset;
      const query = component.properties?.query;
      if (!datasetId || !query) {
        setRows([]);
        setError(editMode ? null : t('widget.noDataSource', { defaultValue: 'No data source configured' }));
        return;
      }
      const listenSource = component.properties?.listenTo || 'capiscoSelectedRow';
      const selectedRow = (window as any)[listenSource] || null;
      const resolved = sqlFor(query, selectedRow);
      if (!force && resolved === lastQueryRef.current) return;
      lastQueryRef.current = resolved;
      try {
        setLoading(true);
        setError(null);
        const limit = parseInt(component.properties?.dataLimit || '500', 10);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: resolved, limit: Number.isNaN(limit) ? 500 : limit }),
          credentials: 'include'
        });
        if (!resp.ok) throw await serverError(resp);
        const result = await resp.json();
        setRows(Array.isArray(result.rows) ? result.rows : []);
      } catch (err) {
        setError(t('widget.loadFailed', { defaultValue: 'The data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err)));
        setRows([]);
      } finally {
        setLoading(false);
      }
       
    },
    [pageQuery.exists, component.dataset, component.properties?.query, component.properties?.dataLimit, component.properties?.listenTo, editMode]
  );

  useEffect(() => { void load(true); }, [load]);

  useEffect(() => {
    const onSelection = () => void load(false);
    const onRefresh = () => void load(true);
    document.addEventListener('row-selected', onSelection);
    document.addEventListener('appbuilder-filters-changed', onRefresh);
    document.addEventListener('appbuilder-data-changed', onRefresh);
    return () => {
      document.removeEventListener('row-selected', onSelection);
      document.removeEventListener('appbuilder-filters-changed', onRefresh);
      document.removeEventListener('appbuilder-data-changed', onRefresh);
    };
  }, [load]);

  const source = pageQuery.exists ? pageQuery.data : rows;
  const effective = source.length > 0 ? source : editMode ? sample : [];
  return {
    rows: effective,
    loading: loading || pageQuery.loading,
    error: pageQuery.exists ? pageQuery.error : error
  };
};

export default SparklineComponent;
