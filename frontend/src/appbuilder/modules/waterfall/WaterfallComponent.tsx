import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ResponsiveContainer, ComposedChart, Bar, Cell, XAxis, YAxis, CartesianGrid, ReferenceLine, Tooltip } from 'recharts';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { usePageQuery } from '../../hooks/usePageData';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, tooltipStyle, useVizTheme, MARKS, axisTick, formatNumber, formatDelta, toNumber, tabularNums } from '../../viz';
import type { LegendEntry, TableColumn } from '../../viz';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { fieldLabel } from '../../utils/fieldLabels';
import { showSummary } from '../widgetSummary';

/**
 * Waterfall for decomposing a total into steps. Implemented as stacked recharts bars with an invisible
 * base: the lower segment ("base") is transparent and lifts the visible delta segment to the running total.
 */

/** Sample data in the editor: start, contributions, final total (1200+340+120-280-90 = 1290). */
const SAMPLE_DATA: any[] = [
  { step: 'Start', value: 1200, is_total: true },
  { step: 'New business', value: 340, is_total: false },
  { step: 'Price change', value: 120, is_total: false },
  { step: 'Cancellations', value: -280, is_total: false },
  { step: 'Returns', value: -90, is_total: false },
  { step: 'Final total', value: 1290, is_total: true }
];

type StepKind = 'plus' | 'minus' | 'total';

interface Step {
  label: string;
  kind: StepKind;
  /** Contribution of the step (for total bars, the running total itself). */
  value: number;
  /** The running total AFTER this step. */
  cumulative: number;
  /** Invisible base segment (the lower end of the visible bar). */
  base: number;
  /** Visible delta segment (always >= 0; the direction is in kind). */
  delta: number;
}

/** Truthiness check for the total field: "false"/"0"/"no" from SQL also count as false. */
const isTruthy = (value: any): boolean => {
  if (value === null || value === undefined || value === false || value === 0 || value === '') return false;
  const s = String(value).trim().toLowerCase();
  return !['false', '0', 'no', 'n'].includes(s);
};

export const WaterfallComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const props = component.properties || {};

  const dataLimit = Math.max(1, parseInt(props.dataLimit || '200', 10) || 200);

  const { rows, loading, error } = useWidgetRows(component, editMode, SAMPLE_DATA);
  const labelField = props.labelField || 'step';
  const valueField = props.valueField || 'value';
  const isTotalField = props.isTotalField || 'is_total';

  // ---------------------------------------------------------------- Preparation
  const model = useMemo(() => {
    const used = rows.slice(0, dataLimit);
    const steps: Step[] = [];
    let cumulative = 0;
    let skipped = 0;
    used.forEach(r => {
      const label = String(r?.[labelField] ?? '-');
      const value = toNumber(r?.[valueField]);
      const total = isTotalField ? isTruthy(r?.[isTotalField]) : false;
      if (total) {
        // Total bars start at zero: the row value is the running total; if it
        // is missing, the running total from the previous steps applies.
        const stand = value === null ? cumulative : value;
        cumulative = stand;
        steps.push({
          label,
          kind: 'total',
          value: stand,
          cumulative: stand,
          base: Math.min(0, stand),
          delta: Math.abs(stand)
        });
        return;
      }
      if (value === null) {
        skipped += 1;
        return;
      }
      const start = cumulative;
      cumulative += value;
      steps.push({
        label,
        kind: value < 0 ? 'minus' : 'plus',
        value,
        cumulative,
        base: Math.min(start, cumulative),
        delta: Math.abs(value)
      });
    });
    return { steps, skipped, truncated: rows.length > used.length, end: cumulative };
  }, [rows, labelField, valueField, isTotalField, dataLimit]);

  // The two ends of the diverging pair; total bars stay neutral
  const colorOf = useCallback(
    (kind: StepKind): string => {
      if (kind === 'plus') return theme.diverging.positive[theme.diverging.positive.length - 1];
      if (kind === 'minus') return theme.diverging.negative[0];
      return theme.deemphasis;
    },
    [theme]
  );

  // ---------------------------------------------------------------- Frame details
  const legend: LegendEntry[] = useMemo(
    () => [
      { label: t('widget.waterfall.increase', { defaultValue: 'Increase' }), color: colorOf('plus') },
      { label: t('widget.waterfall.decrease', { defaultValue: 'Decrease' }), color: colorOf('minus') },
      { label: t('widget.sum', { defaultValue: 'Sum' }), color: colorOf('total') }
    ],
    [colorOf, t]
  );

  const notes: string[] = [];
  if (model.truncated) {
    notes.push(
      t('widget.rowsCappedDrawn', {
        defaultValue: 'Truncated: only the first {{limit}} of {{all}} rows are drawn.',
        limit: formatNumber(dataLimit),
        all: formatNumber(rows.length)
      })
    );
  }
  if (model.skipped > 0) {
    notes.push(
      t('widget.skippedNoValue', {
        defaultValue: '{{n}} rows without a value that can be evaluated were skipped.',
        n: formatNumber(model.skipped)
      })
    );
  }

  const tableColumns: TableColumn[] = [
    { key: 'label', label: fieldLabel(labelField, t), align: 'left' },
    { key: 'delta', label: t('widget.waterfall.contribution', { defaultValue: 'Contribution' }), align: 'right' },
    { key: 'stand', label: t('widget.waterfall.level', { defaultValue: 'Level' }), align: 'right' }
  ];
  const tableRows = useMemo(
    () =>
      model.steps.map(s => ({
        label: s.label,
        delta: s.kind === 'total' ? '-' : formatDelta(s.value, 0, false),
        stand: formatNumber(s.cumulative)
      })),
    [model.steps]
  );

  const subtitle =
    labelField + ' / ' + valueField + ' · ' + t('widget.waterfall.finalLevel', { defaultValue: 'Final level {{value}}', value: formatNumber(model.end) });

  /** Tooltip: signed contribution and running total, values via formatNumber. */
  const renderTip = useCallback(
    (tip: any) => {
      if (!tip?.active || !tip?.payload || tip.payload.length === 0) return null;
      const step: Step | undefined = tip.payload[0]?.payload;
      if (!step) return null;
      return (
        <div style={{ ...tooltipStyle(theme), whiteSpace: 'nowrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
            <span style={{ width: 8, height: 8, borderRadius: 'var(--apb-radius-sm)', background: colorOf(step.kind) }} />
            <span style={{ color: theme.ink.secondary }}>{step.label}</span>
          </div>
          {step.kind !== 'total' && (
            <div style={tabularNums}>
              {t('widget.waterfall.contribution', { defaultValue: 'Contribution' })}: {formatDelta(step.value, 0, false)}
            </div>
          )}
          <div style={tabularNums}>
            {t('widget.waterfall.level', { defaultValue: 'Level' })}: {formatNumber(step.cumulative)}
          </div>
        </div>
      );
    },
    [theme, colorOf]
  );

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
        title={resolveI18n(component.content, t) || t('widget.waterfall.title', { defaultValue: 'Waterfall' })}
        showSummary={showSummary(component.properties)}
        summary={subtitle}
        legend={legend}
        loading={loading}
        error={error}
        empty={model.steps.length === 0 && !loading}
        emptyText={t('widget.waterfall.noSteps', { defaultValue: 'No steps that can be evaluated' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <div style={{ width: '100%', height: '100%', minHeight: 0 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={model.steps} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={theme.grid} strokeWidth={MARKS.gridWidth} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: MARKS.axisFontSize, fill: theme.ink.secondary }}
                axisLine={{ stroke: theme.axis }}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                tick={{ fontSize: MARKS.axisFontSize, fill: theme.ink.secondary }}
                tickFormatter={axisTick}
                axisLine={false}
                tickLine={false}
                width={56}
                domain={[(dataMin: number) => Math.min(0, dataMin), (dataMax: number) => Math.max(0, dataMax)]}
              />
              <Tooltip content={renderTip} cursor={{ fill: theme.plane }} />
              {/* Keep the zero line visible - bars carry magnitude */}
              <ReferenceLine y={0} stroke={theme.axis} strokeWidth={MARKS.gridWidth} />
              {/* Invisible base: lifts the delta to the running total */}
              <Bar dataKey="base" stackId="waterfall" fill="transparent" isAnimationActive={false} />
              <Bar
                dataKey="delta"
                stackId="waterfall"
                maxBarSize={MARKS.barMaxThickness}
                radius={[MARKS.barRadius, MARKS.barRadius, 0, 0]}
                isAnimationActive={false}
              >
                {model.steps.map((s, i) => (
                  <Cell key={i} fill={colorOf(s.kind)} />
                ))}
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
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
        const limit = parseInt(component.properties?.dataLimit || '200', 10);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: resolved, limit: Number.isNaN(limit) ? 200 : limit }),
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

export default WaterfallComponent;
