import { usePlotMinHeight } from '../vizkit/plotHeight';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Tooltip } from 'recharts';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { usePageQuery } from '../../hooks/usePageData';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, tooltipStyle, useVizTheme, MARKS, seriesColor, axisTick, formatNumber, toNumber, tabularNums } from '../../viz';
import type { LegendEntry, TableColumn } from '../../viz';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { fieldLabel } from '../../utils/fieldLabels';
import { uiLocale } from '../../../utils/intlLocale';
import { textMap } from '../vizkit/options';
import { showSummary } from '../widgetSummary';

/**
 * Radar chart comparing a few series across shared attributes: wide data makes every valueFields column an area with
 * axisField as the axis label. Long data groups rows into series by seriesField and takes the first valueFields column
 * as the value.
 */

const SERIES_CEILING = 8;
const AXIS_CEILING = 12;

interface SeriesDef {
  /** Collision-free data key (s0, s1, ...). */
  key: string;
  label: string;
  color: string;
}

/** Sample data in the editor: two product profiles over six traits (wide). */
const SAMPLE_DATA = [
  { feature: 'Price', product_a: 62, product_b: 84 },
  { feature: 'Quality', product_a: 88, product_b: 71 },
  { feature: 'Service', product_a: 74, product_b: 58 },
  { feature: 'Delivery time', product_a: 55, product_b: 79 },
  { feature: 'Range', product_a: 68, product_b: 66 },
  { feature: 'Advice', product_a: 81, product_b: 49 }
];

export const RadarComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const props = component.properties || {};
  const plotMinHeight = usePlotMinHeight(component);

  const axisField = props.axisField || 'feature';
  const valueFields = props.valueFields || 'product_a,product_b';
  const seriesField = props.seriesField || '';

  const { rows, loading, error } = useWidgetRows(component, editMode, SAMPLE_DATA);

  // ---------------------------------------------------------------- Preparation
  const prepared = useMemo(() => {
    const fields = valueFields
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const empty = {
      chartData: [] as any[],
      series: [] as SeriesDef[],
      droppedSeries: 0,
      droppedAxes: 0,
      valueLabel: fields[0] || ''
    };
    if (fields.length === 0) return empty;

    // Collect axis values in order of appearance - the order of the data is
    // the meaningful order of the attributes.
    const axisOrder: string[] = [];
    const seen = new Set<string>();
    rows.forEach(r => {
      const a = String(r?.[axisField] ?? '').trim();
      if (!a || seen.has(a)) return;
      seen.add(a);
      axisOrder.push(a);
    });
    const keptAxes = axisOrder.slice(0, AXIS_CEILING);
    const droppedAxes = axisOrder.length - keptAxes.length;
    const axisIndex = new Map(keptAxes.map((a, i) => [a, i]));
    if (keptAxes.length === 0) return empty;

    if (!seriesField) {
      // Wide mode: every column a series, colour index = position in the list
      const usedFields = fields.slice(0, SERIES_CEILING);
      const droppedSeries = fields.length - usedFields.length;
      const series: SeriesDef[] = usedFields.map((f, i) => ({
        key: `s${i}`,
        label: f,
        color: seriesColor(theme, i)
      }));

      const acc = keptAxes.map(a => {
        const row: any = { axis: a };
        usedFields.forEach((_f, i) => {
          row[`_sum${i}`] = 0;
          row[`_cnt${i}`] = 0;
        });
        return row;
      });
      rows.forEach(r => {
        const idx = axisIndex.get(String(r?.[axisField] ?? '').trim());
        if (idx === undefined) return;
        usedFields.forEach((f, i) => {
          const v = toNumber(r?.[f]);
          if (v === null) return;
          acc[idx][`_sum${i}`] += v;
          acc[idx][`_cnt${i}`] += 1;
        });
      });
      const chartData = acc.map(row => {
        const out: any = { axis: row.axis };
        usedFields.forEach((_f, i) => {
          // Missing values count as 0 - radar polygons need closed shapes
          out[`s${i}`] = row[`_cnt${i}`] > 0 ? row[`_sum${i}`] / row[`_cnt${i}`] : 0;
        });
        return out;
      });
      return { chartData, series, droppedSeries, droppedAxes, valueLabel: '' };
    }

    // Long mode: group rows by seriesField, value = the first column. The eight most frequent series
    // remain, the rest is dropped (a radar with an "other" catch-all would be meaningless).
    const valueField = fields[0];
    const counts = new Map<string, number>();
    rows.forEach(r => {
      const name = String(r?.[seriesField] ?? '-');
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    const ranked = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const keptNames = ranked
      .slice(0, SERIES_CEILING)
      .map(([name]) => name)
      .sort((a, b) => a.localeCompare(b, uiLocale()));
    const droppedSeries = ranked.length - keptNames.length;
    const seriesIndex = new Map(keptNames.map((n, i) => [n, i]));
    const series: SeriesDef[] = keptNames.map((n, i) => ({
      key: `s${i}`,
      label: n,
      color: seriesColor(theme, i)
    }));

    const acc = keptAxes.map(a => {
      const row: any = { axis: a };
      keptNames.forEach((_n, i) => {
        row[`_sum${i}`] = 0;
        row[`_cnt${i}`] = 0;
      });
      return row;
    });
    rows.forEach(r => {
      const ai = axisIndex.get(String(r?.[axisField] ?? '').trim());
      const si = seriesIndex.get(String(r?.[seriesField] ?? '-'));
      if (ai === undefined || si === undefined) return;
      const v = toNumber(r?.[valueField]);
      if (v === null) return;
      acc[ai][`_sum${si}`] += v;
      acc[ai][`_cnt${si}`] += 1;
    });
    const chartData = acc.map(row => {
      const out: any = { axis: row.axis };
      keptNames.forEach((_n, i) => {
        out[`s${i}`] = row[`_cnt${i}`] > 0 ? row[`_sum${i}`] / row[`_cnt${i}`] : 0;
      });
      return out;
    });
    return { chartData, series, droppedSeries, droppedAxes, valueLabel: valueField };
  }, [rows, axisField, valueFields, seriesField, theme]);

  // A value column's name reads as its field label, a seriesLabels entry (column or series value -> text, t:key) wins
  const seriesLabels = useMemo(() => textMap(props.seriesLabels), [props.seriesLabels]);
  const series = useMemo(
    () =>
      prepared.series.map(s => ({
        ...s,
        label: seriesLabels[s.label] ? resolveI18n(seriesLabels[s.label], t) : seriesField ? s.label : fieldLabel(s.label, t)
      })),
    [prepared.series, seriesLabels, seriesField, t]
  );

  // ---------------------------------------------------------------- Frame details
  const legend: LegendEntry[] = useMemo(() => series.map(s => ({ label: s.label, color: s.color })), [series]);

  const subtitleParts: string[] = [
    axisField,
    t('widget.seriesCount', { defaultValue: '{{n}} series', n: series.length }),
    t('widget.axisCount', { defaultValue: '{{n}} axes', n: prepared.chartData.length })
  ];
  if (prepared.valueLabel) {
    subtitleParts.push(
      t('widget.radar.valueAverage', {
        defaultValue: 'Value: {{label}} (average)',
        label: fieldLabel(prepared.valueLabel, t)
      })
    );
  }

  const notes: string[] = [];
  if (prepared.droppedAxes > 0) {
    notes.push(
      t('widget.radar.axesTruncated', {
        defaultValue: 'Truncated: {{n}} more axis values are not drawn (at most {{max}} axes).',
        n: prepared.droppedAxes,
        max: AXIS_CEILING
      })
    );
  }
  if (prepared.droppedSeries > 0) {
    notes.push(
      t('widget.seriesTruncated', {
        defaultValue: '{{n}} more series are not drawn (at most {{max}} series).',
        n: prepared.droppedSeries,
        max: SERIES_CEILING
      })
    );
  }

  const tableColumns: TableColumn[] = [
    { key: 'axis', label: fieldLabel(axisField, t), align: 'left' },
    ...series.map(s => ({ key: s.key, label: s.label, align: 'right' as const }))
  ];

  const hasSeries = series.length > 0;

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
        title={resolveI18n(component.content, t) || 'Radar'}
        showSummary={showSummary(component.properties)}
        summary={subtitleParts.join(' · ')}
        legend={legend}
        loading={loading}
        error={error}
        empty={(prepared.chartData.length === 0 || !hasSeries) && !loading}
        // No rows is "no data", not a configuration fault - in long format the series come from the rows themselves.
        emptyText={
          rows.length === 0
            ? resolveI18n(props.emptyText, t) || t('widget.noData', { defaultValue: 'No data' })
            : hasSeries || valueFields.split(',').some(s => s.trim())
              ? t('widget.noUsableValues', { defaultValue: 'No usable values' })
              : t('widget.radar.noValueColumns', { defaultValue: 'No value columns (valueFields) configured' })
        }
        tableColumns={tableColumns}
        tableRows={prepared.chartData}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <ResponsiveContainer width="100%" height="100%" minHeight={plotMinHeight}>
          <RadarChart data={prepared.chartData} cx="50%" cy="50%" outerRadius="64%" margin={{ top: 18, right: 38, bottom: 18, left: 38 }}>
            <PolarGrid stroke={theme.grid} />
            <PolarAngleAxis dataKey="axis" tick={{ fontSize: MARKS.axisFontSize, fill: theme.ink.secondary }} />
            <PolarRadiusAxis
              angle={prepared.chartData.length >= 4 ? Math.round(90 - 180 / prepared.chartData.length) : 65}
              tick={{ fontSize: '11px', fill: theme.ink.muted }}
              tickFormatter={axisTick}
              stroke={theme.axis}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              content={(tp: any) => {
                if (!tp?.active || !tp?.payload || tp.payload.length === 0) return null;
                return (
                  <div style={tooltipStyle(theme)}>
                    <div style={{ color: theme.ink.secondary, marginBottom: 3 }}>{tp.label}</div>
                    {series.map(s => {
                      const entry = tp.payload.find((p: any) => p.dataKey === s.key);
                      if (!entry) return null;
                      const v = toNumber(entry.value);
                      return (
                        <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          <span style={{ width: 8, height: 8, borderRadius: 'var(--apb-radius-sm)', background: s.color }} />
                          <span style={{ color: theme.ink.secondary }}>{s.label}</span>
                          <span style={tabularNums}>{v === null ? '-' : formatNumber(v, Number.isInteger(v) ? 0 : 2)}</span>
                        </div>
                      );
                    })}
                  </div>
                );
              }}
            />
            {series.map(s => (
              <Radar
                key={s.key}
                name={s.label}
                dataKey={s.key}
                stroke={s.color}
                strokeWidth={MARKS.lineWidth}
                fill={s.color}
                fillOpacity={MARKS.areaOpacity}
                isAnimationActive={false}
              />
            ))}
          </RadarChart>
        </ResponsiveContainer>
      </ChartFrame>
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
        const limit = parseInt(component.properties?.dataLimit || '1000', 10);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: resolved, limit: Number.isNaN(limit) ? 1000 : limit }),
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

  useEffect(() => {
    void load(true);
  }, [load]);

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

export default RadarComponent;
