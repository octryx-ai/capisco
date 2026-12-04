import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { usePageQuery } from '../../hooks/usePageData';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, useVizTheme, MARKS, seriesColor, axisTick, niceTicks, formatNumber, tabularNums } from '../../viz';
import type { TableColumn } from '../../viz';
import { boxplotStats } from '../../viz/stats';
import type { BoxplotStats } from '../../viz/stats';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { fieldLabel } from '../../utils/fieldLabels';

/**
 * Boxplot: distribution of a numeric field, optionally one box per group. Its own SVG: recharts knows no
 * Tukey boxes with whiskers and outliers.
 */

const OUTLIER_RADIUS = 3;

/** Truncate the label to the available width (the rest is in the table). */
const shorten = (text: string, maxChars: number): string => (text.length <= maxChars ? text : text.slice(0, Math.max(1, maxChars - 1)) + '…');

/**
 * Sample data in the editor: three groups with different spread and one clear
 * outlier in "Online".
 */
const SAMPLE_DATA = (() => {
  const rows: any[] = [];
  let seed = 23;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 40; i += 1) rows.push({ channel: 'Branch A', duration: Math.round(48 + (rnd() - 0.5) * 12) });
  for (let i = 0; i < 40; i += 1) rows.push({ channel: 'Branch B', duration: Math.round(70 + (rnd() - 0.5) * 46) });
  for (let i = 0; i < 40; i += 1) rows.push({ channel: 'Online', duration: Math.round(38 + (rnd() - 0.5) * 22) });
  rows.push({ channel: 'Online', duration: 180 }); // one clear outlier
  return rows;
})();

interface GroupBox {
  label: string;
  stats: BoxplotStats;
}

export const BoxplotComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const props = component.properties || {};

  const groupField = props.groupField || '';
  // In the editor, show groups even without a configuration so the preview carries
  const effectiveGroupField = groupField || (editMode ? 'channel' : '');

  const { rows, loading, error } = useWidgetRows(component, editMode, SAMPLE_DATA);
  const valueField = props.valueField || 'duration';

  // ---------------------------------------------------------------- Kennzahlen
  const model = useMemo(() => {
    // Group in order of first appearance; without a group field, one box
    const order: string[] = [];
    const buckets = new Map<string, any[]>();
    rows.forEach(r => {
      if (!r) return;
      const key = effectiveGroupField ? String(r[effectiveGroupField] ?? '-') : valueField;
      let list = buckets.get(key);
      if (!list) {
        list = [];
        buckets.set(key, list);
        order.push(key);
      }
      list.push(r[valueField]);
    });

    // Statistics ONLY via boxplotStats; groups without valid values drop out
    const groups: GroupBox[] = [];
    let droppedGroups = 0;
    order.forEach(label => {
      const stats = boxplotStats(buckets.get(label)!);
      if (stats) groups.push({ label, stats });
      else droppedGroups += 1;
    });

    // Value range including the outliers (min/max cover them)
    let lo = Infinity;
    let hi = -Infinity;
    let total = 0;
    let outlierCount = 0;
    groups.forEach(g => {
      if (g.stats.min < lo) lo = g.stats.min;
      if (g.stats.max > hi) hi = g.stats.max;
      total += g.stats.n;
      outlierCount += g.stats.outliers.length;
    });

    return { groups, lo, hi, total, outlierCount, droppedGroups };
  }, [rows, effectiveGroupField, valueField]);

  // ---------------------------------------------------------------- Geometrie
  const { ref: boxRef, size } = useBoxSize();
  const margin = { top: 10, right: 16, bottom: 24, left: 56 };
  const plotW = Math.max(0, size.w - margin.left - margin.right);
  const plotH = Math.max(0, size.h - margin.top - margin.bottom);

  const axes = useMemo(() => {
    if (model.groups.length === 0) return null;
    const ticks = niceTicks(model.lo, model.hi, 5);
    const domain: [number, number] = ticks.length < 2 ? [model.lo - 1, model.hi + 1] : [ticks[0], ticks[ticks.length - 1]];
    return { ticks, domain };
  }, [model.groups.length, model.lo, model.hi]);

  /** Map a value onto the y axis (top = large). */
  const toY = useCallback(
    (v: number): number => {
      if (!axes) return 0;
      const [d0, d1] = axes.domain;
      const span = d1 - d0 || 1;
      return margin.top + plotH - ((v - d0) / span) * plotH;
    },
    [axes, margin.top, plotH]
  );

  const band = model.groups.length > 0 ? plotW / model.groups.length : 0;
  // A box never fills the whole band width; narrower with many groups
  const boxW = Math.max(6, Math.min(48, band * 0.5));
  const charW = MARKS.axisFontSize * 0.6;
  const labelMaxChars = Math.max(3, Math.floor(Math.max(0, band - 6) / charW));
  // Thin out the group labels rather than letting them overlap
  const labelStride = band > 0 ? Math.max(1, Math.ceil((4 * charW + 8) / band)) : 1;

  // One hue: a light step of the sequential ramp as fill, the primary slot as line
  const stroke = seriesColor(theme, 0);
  const fill = theme.sequential[2];

  // ---------------------------------------------------------------- Rahmenangaben
  const subtitle = [
    effectiveGroupField ? t('widget.byField', { defaultValue: '{{value}} by {{group}}', value: valueField, group: effectiveGroupField }) : valueField,
    model.groups.length === 1
      ? t('widget.boxplot.boxOne', { defaultValue: '{{n}} box', n: formatNumber(model.groups.length) })
      : t('widget.boxplot.boxMany', { defaultValue: '{{n}} boxes', n: formatNumber(model.groups.length) }),
    `n = ${formatNumber(model.total)}`,
    model.outlierCount > 0 ? t('widget.outlierCount', { defaultValue: '{{n}} outliers', n: formatNumber(model.outlierCount) }) : null
  ]
    .filter(Boolean)
    .join(' · ');

  const notes: string[] = [];
  if (model.droppedGroups > 0) {
    notes.push(
      t('widget.boxplot.droppedGroups', {
        defaultValue: '{{n}} groups without numeric values in "{{field}}" were left out.',
        n: model.droppedGroups,
        field: valueField
      })
    );
  }
  if (model.groups.some(g => g.label.length > labelMaxChars)) {
    notes.push(
      t('widget.boxplot.labelsShortened', {
        defaultValue: 'Group labels shortened (…); the full names are in the table.'
      })
    );
  }
  if (labelStride > 1) {
    notes.push(
      t('widget.boxplot.labelsThinned', {
        defaultValue: 'Group labels thinned out (every {{n}}. group); all values are in the table.',
        n: labelStride
      })
    );
  }

  const tableColumns: TableColumn[] = [
    { key: 'group', label: fieldLabel(effectiveGroupField, t) || t('widget.group', { defaultValue: 'Group' }), align: 'left' },
    { key: 'n', label: 'n', align: 'right' },
    { key: 'min', label: 'Min', align: 'right' },
    { key: 'q1', label: 'Q1', align: 'right' },
    { key: 'median', label: 'Median', align: 'right' },
    { key: 'q3', label: 'Q3', align: 'right' },
    { key: 'max', label: 'Max', align: 'right' },
    { key: 'outliers', label: t('widget.outliers', { defaultValue: 'Outliers' }), align: 'right' }
  ];
  const tableRows = useMemo(
    () =>
      model.groups.map(g => ({
        group: g.label,
        n: g.stats.n,
        min: g.stats.min,
        q1: g.stats.q1,
        median: g.stats.median,
        q3: g.stats.q3,
        max: g.stats.max,
        outliers: g.stats.outliers.length
      })),
    [model.groups]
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
        title={resolveI18n(component.content, t) || 'Boxplot'}
        subtitle={subtitle}
        loading={loading}
        error={error}
        empty={model.groups.length === 0 && !loading}
        emptyText={t('widget.noUsableValues', { defaultValue: 'No usable values' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100%', minHeight: 0 }}>
          {size.w > 0 && size.h > 0 && axes && plotH > 0 && (
            <svg width={size.w} height={size.h} style={{ display: 'block' }}>
              {/* Y axis: hairline grid on round steps */}
              {axes.ticks.map(v => {
                const y = toY(v);
                return (
                  <g key={`gy-${v}`}>
                    <line x1={margin.left} x2={margin.left + plotW} y1={y} y2={y} stroke={theme.grid} strokeWidth={MARKS.gridWidth} />
                    <text x={margin.left - 8} y={y + 3} textAnchor="end" fontSize={MARKS.axisFontSize} fill={theme.ink.secondary} style={tabularNums as any}>
                      {axisTick(v)}
                    </text>
                  </g>
                );
              })}
              <line
                x1={margin.left}
                x2={margin.left + plotW}
                y1={margin.top + plotH}
                y2={margin.top + plotH}
                stroke={theme.axis}
                strokeWidth={MARKS.gridWidth}
              />

              {/* Boxes: statistics from boxplotStats, only geometry here */}
              {model.groups.map((g, i) => {
                const cx = margin.left + i * band + band / 2;
                const x0 = cx - boxW / 2;
                const s = g.stats;
                const yQ1 = toY(s.q1);
                const yQ3 = toY(s.q3);
                const yMed = toY(s.median);
                const yWLo = toY(s.whiskerLow);
                const yWHi = toY(s.whiskerHigh);
                const capW = boxW * 0.6;
                const boxH = Math.max(1, yQ1 - yQ3);
                const titleText =
                  `${g.label}\n` +
                  `n = ${formatNumber(s.n)}\n` +
                  `Min ${axisTick(s.min)} · Q1 ${axisTick(s.q1)} · Median ${axisTick(s.median)} · Q3 ${axisTick(s.q3)} · Max ${axisTick(s.max)}\n` +
                  `Whisker ${axisTick(s.whiskerLow)} – ${axisTick(s.whiskerHigh)}` +
                  (s.outliers.length > 0 ? '\n' + t('widget.outlierCount', { defaultValue: '{{n}} outliers', n: s.outliers.length }) : '');
                return (
                  <g key={g.label}>
                    <title>{titleText}</title>
                    {/* Whiskers with end caps */}
                    <line x1={cx} x2={cx} y1={yWHi} y2={yQ3} stroke={stroke} strokeWidth={1} />
                    <line x1={cx} x2={cx} y1={yQ1} y2={yWLo} stroke={stroke} strokeWidth={1} />
                    <line x1={cx - capW / 2} x2={cx + capW / 2} y1={yWHi} y2={yWHi} stroke={stroke} strokeWidth={1} />
                    <line x1={cx - capW / 2} x2={cx + capW / 2} y1={yWLo} y2={yWLo} stroke={stroke} strokeWidth={1} />
                    {/* Box Q1..Q3 */}
                    <rect x={x0} y={yQ3} width={boxW} height={boxH} fill={fill} stroke={stroke} strokeWidth={1} />
                    {/* Median-Linie, 2px */}
                    <line x1={x0} x2={x0 + boxW} y1={yMed} y2={yMed} stroke={stroke} strokeWidth={2} />
                    {/* Outliers as dots */}
                    {s.outliers.map((v, oi) => (
                      <circle key={oi} cx={cx} cy={toY(v)} r={OUTLIER_RADIUS} fill={stroke} fillOpacity={0.85} stroke={theme.surface} strokeWidth={1} />
                    ))}
                  </g>
                );
              })}

              {/* group labels */}
              {model.groups.map((g, i) =>
                i % labelStride === 0 ? (
                  <text
                    key={`l-${g.label}`}
                    x={margin.left + i * band + band / 2}
                    y={margin.top + plotH + 16}
                    textAnchor="middle"
                    fontSize={MARKS.axisFontSize}
                    fill={theme.ink.secondary}
                  >
                    {shorten(g.label, labelMaxChars)}
                  </text>
                ) : null
              )}
            </svg>
          )}
        </div>
      </ChartFrame>
    </div>
  );
};

/**
 * Observe the container size - the height includes the axis labels. The node reaches the state via a
 * callback ref: in the empty and error states ChartFrame renders no children, so the measuring container
 * only comes into existence later.
 */
const useBoxSize = () => {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!node) return;
    const update = () => setSize({ w: node.clientWidth, h: node.clientHeight });
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(node);
    return () => ro.disconnect();
  }, [node]);
  return { ref: setNode, size };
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
        const limit = parseInt(component.properties?.dataLimit || '20000', 10);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: resolved, limit: Number.isNaN(limit) ? 20000 : limit }),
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

export default BoxplotComponent;
