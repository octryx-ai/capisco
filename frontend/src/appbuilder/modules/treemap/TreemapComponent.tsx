import { usePlotMinHeight } from '../vizkit/plotHeight';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Treemap, ResponsiveContainer, Tooltip } from 'recharts';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { usePageQuery } from '../../hooks/usePageData';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, tooltipStyle, useVizTheme, MARKS, seriesColor, sequentialStep, inkOnFill, formatNumber, formatPercent, toNumber, tabularNums } from '../../viz';
import type { LegendEntry, TableColumn } from '../../viz';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { fieldLabel } from '../../utils/fieldLabels';
import { GROUP_CEILING, OTHER, groupFieldsOf, prepareTreemap } from './treemapModel';
import { showSummary } from '../widgetSummary';

/**
 * Treemap for shares of a whole (recharts Treemap, up to three group levels). Colour: the top-level groups as fixed
 * categorical slots, a colorField on a sequential scale, otherwise the value itself (see treemapModel.ts).
 */

/** Minimum size of a tile for a direct label. */
const LABEL_MIN_W = 56;
const LABEL_MIN_H = 30;
/** From this height on, the value line fits as well. */
const VALUE_MIN_H = 46;

/** Sample data in the editor: revenue per product with categories. */
const SAMPLE_DATA = [
  { name: 'Laptop', value: 4200, category: 'Hardware' },
  { name: 'Monitor', value: 2900, category: 'Hardware' },
  { name: 'Keyboard', value: 800, category: 'Hardware' },
  { name: 'Office suite', value: 6100, category: 'Software' },
  { name: 'Design tool', value: 3400, category: 'Software' },
  { name: 'Antivirus', value: 1300, category: 'Software' },
  { name: 'Installation', value: 2500, category: 'Services' },
  { name: 'Training', value: 1700, category: 'Services' },
  { name: 'Support plan', value: 2100, category: 'Services' },
  { name: 'Cables', value: 900, category: 'Accessories' },
  { name: 'Bags', value: 1500, category: 'Accessories' },
  { name: 'Adapters', value: 300, category: 'Accessories' }
];

/**
 * Tile content: recharts injects x/y/width/height/depth and the node's data
 * fields; theme and hasGroups come in as props of our own.
 */
const TreemapTile: React.FC<any> = props => {
  const { x, y, width, height, depth, theme, levels } = props;
  const leafDepth = levels + 1;
  // Group nodes and the root draw nothing - the leaves fill the area
  if (depth !== leafDepth || width <= 0 || height <= 0) return null;

  const fill: string = props.fill || theme.deemphasis;
  const name: string = String(props.name ?? '-');
  const value = toNumber(props.value);
  const ink = inkOnFill(fill);

  // Direct label only when it definitely fits (otherwise the tooltip takes
  // over); names roughly truncated to the tile width (about 6.5px per
  // character)
  const showLabel = width >= LABEL_MIN_W && height >= LABEL_MIN_H;
  const showValue = showLabel && height >= VALUE_MIN_H;
  const maxChars = Math.max(3, Math.floor((width - 10) / 6.5));
  const text = name.length > maxChars ? name.slice(0, maxChars - 1) + '…' : name;

  return (
    <g>
      {/* A 2px gap between touching tiles - not a border */}
      <rect x={x} y={y} width={width} height={height} fill={fill} stroke={theme.surface} strokeWidth={MARKS.surfaceGap} />
      {showLabel && (
        <text x={x + 6} y={y + 16} fontSize={MARKS.labelFontSize} fill={ink}>
          {text}
        </text>
      )}
      {showValue && value !== null && (
        <text x={x + 6} y={y + 30} fontSize={MARKS.labelFontSize} fill={ink} fillOpacity={0.8} style={tabularNums as any}>
          {formatNumber(value, Number.isInteger(value) ? 0 : 2)}
        </text>
      )}
    </g>
  );
};

/** Hover text of a tile: name, group, value and its share of the whole - every word through i18n. */
export const TreemapTooltip: React.FC<{
  active: boolean;
  node: any;
  theme: ReturnType<typeof useVizTheme>;
  groupField: string;
  valueField: string;
  colorField?: string;
  total: number;
}> = ({ active, node, theme, groupField, valueField, colorField, total }) => {
  const { t } = useTranslation();
  if (!active || !node) return null;
  const v = toNumber(node.value);
  const groups = groupFieldsOf(groupField);
  const path: string[] = Array.isArray(node.path) ? node.path : [node.group];
  const shown = (value: unknown) => (value === OTHER ? t('widget.otherCategory', { defaultValue: 'Other' }) : String(value ?? '-'));
  return (
    <div style={tooltipStyle(theme)}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
        <span style={{ width: 8, height: 8, borderRadius: 'var(--apb-radius-sm)', background: node.fill || theme.deemphasis }} />
        <span style={{ color: theme.ink.secondary }}>{String(node.name ?? '-')}</span>
      </div>
      {groups.map((g, i) =>
        path[i] ? (
          <div key={g} style={{ color: theme.ink.secondary }}>
            {fieldLabel(g, t)}: {shown(path[i])}
          </div>
        ) : null
      )}
      <div style={tabularNums}>
        {fieldLabel(valueField, t)}: {v === null ? '-' : formatNumber(v, Number.isInteger(v) ? 0 : 2)}
      </div>
      {colorField && colorField !== valueField && (
        <div style={tabularNums}>
          {fieldLabel(colorField, t)}: {node.colorValue === null || node.colorValue === undefined ? '-' : formatNumber(node.colorValue, Number.isInteger(node.colorValue) ? 0 : 2)}
        </div>
      )}
      {v !== null && total > 0 && (
        <div style={{ ...tabularNums, color: theme.ink.secondary }}>
          {t('widget.share', { defaultValue: 'Share' })}: {formatPercent(v / total, 1)}
        </div>
      )}
    </div>
  );
};

export const TreemapComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const otherLabel: string = t('widget.otherCategory', { defaultValue: 'Other' });
  const theme = useVizTheme();
  const props = component.properties || {};
  const plotMinHeight = usePlotMinHeight(component);

  const labelField = props.labelField || 'name';
  const groupField = props.groupField || '';
  const groupFields = useMemo(() => groupFieldsOf(groupField), [groupField]);
  const colorField = props.colorField || '';
  const dataLimit = Math.max(1, parseInt(props.dataLimit || '100', 10) || 100);

  const { rows, loading, error } = useWidgetRows(component, editMode, SAMPLE_DATA);
  const valueField = props.valueField || 'value';

  const prepared = useMemo(
    () => prepareTreemap(rows, { labelField, valueField, groupFields, colorField, dataLimit }, theme),
    [rows, labelField, valueField, groupFields, colorField, dataLimit, theme]
  );

  // ---------------------------------------------------------------- Frame details
  const legend: LegendEntry[] = useMemo(() => {
    if (colorField) {
      if (!prepared.colorRange) return [];
      const { lo, hi } = prepared.colorRange;
      const width = hi - lo;
      return [lo, (lo + hi) / 2, hi].map(v => ({
        label: formatNumber(v, Number.isInteger(v) ? 0 : 2),
        color: sequentialStep(theme, width === 0 ? 0.5 : (v - lo) / width)
      }));
    }
    if (groupFields.length === 0) return [];
    const names = [...prepared.colorOrder];
    if (prepared.leaves.some(l => l.group === OTHER)) names.push(OTHER);
    return names.map(name => {
      const idx = prepared.colorOrder.indexOf(name);
      return { label: name === OTHER ? otherLabel : name, color: name === OTHER ? theme.deemphasis : seriesColor(theme, idx < 0 ? 0 : idx) };
    });
  }, [colorField, groupFields, prepared.colorOrder, prepared.colorRange, prepared.leaves, theme, otherLabel]);

  const subtitleParts: string[] = [
    `${fieldLabel(labelField, t)} / ${fieldLabel(valueField, t)}`,
    `n = ${formatNumber(prepared.leaves.length)}`,
    t('widget.totalOf', {
      defaultValue: 'Total {{value}}',
      value: formatNumber(prepared.total, Number.isInteger(prepared.total) ? 0 : 2)
    })
  ];

  const notes: string[] = [];
  if (prepared.droppedLeaves > 0) {
    notes.push(
      t('widget.treemap.tilesCapped', {
        defaultValue: 'Truncated: {{shown}} of {{all}} tiles drawn (the largest by value; limit {{limit}}).',
        shown: formatNumber(prepared.leaves.length),
        all: formatNumber(prepared.leaves.length + prepared.droppedLeaves),
        limit: formatNumber(dataLimit)
      })
    );
  }
  if (prepared.droppedGroups > 0) {
    notes.push(
      t('widget.groupsBundled', {
        defaultValue: '{{n}} more groups are bundled into "{{other}}" (at most {{max}} groups).',
        n: prepared.droppedGroups,
        other: otherLabel,
        max: GROUP_CEILING
      })
    );
  }
  if (prepared.invalid > 0) {
    notes.push(
      t('widget.treemap.invalidRows', {
        defaultValue: '{{n}} rows without a positive value cannot be drawn.',
        n: prepared.invalid
      })
    );
  }

  const tableColumns: TableColumn[] = [
    { key: 'label', label: fieldLabel(labelField, t), align: 'left' },
    ...groupFields.map((g, i) => ({ key: `group${i}`, label: fieldLabel(g, t), align: 'left' as const })),
    { key: 'value', label: fieldLabel(valueField, t), align: 'right' },
    ...(colorField && colorField !== valueField ? [{ key: 'colorValue', label: fieldLabel(colorField, t), align: 'right' as const }] : []),
    { key: 'share', label: t('widget.share', { defaultValue: 'Share' }), align: 'right', format: 'percent' }
  ];
  const tableRows = useMemo(
    () =>
      prepared.leaves.map(l => ({
        label: l.label,
        ...Object.fromEntries(l.path.map((g, i) => [`group${i}`, g === OTHER ? otherLabel : g])),
        value: l.value,
        colorValue: l.colorValue,
        share: prepared.total > 0 ? l.value / prepared.total : 0
      })),
    [prepared.leaves, prepared.total, otherLabel]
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
        title={resolveI18n(component.content, t) || 'Treemap'}
        showSummary={showSummary(component.properties)}
        summary={subtitleParts.join(' · ')}
        legend={legend}
        loading={loading}
        error={error}
        empty={prepared.leaves.length === 0 && !loading}
        emptyText={t('widget.noUsableValues', { defaultValue: 'No usable values' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <ResponsiveContainer width="100%" height="100%" minHeight={plotMinHeight}>
          <Treemap
            data={prepared.data}
            dataKey="value"
            nameKey="name"
            isAnimationActive={false}
            content={<TreemapTile theme={theme} levels={groupFields.length} />}
          >
            <Tooltip
              content={(tp: any) => (
                <TreemapTooltip
                  active={!!tp?.active}
                  node={tp?.payload?.[0]?.payload}
                  theme={theme}
                  groupField={groupField}
                  valueField={valueField}
                  colorField={colorField}
                  total={prepared.total}
                />
              )}
            />
          </Treemap>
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
        const limit = parseInt(component.properties?.dataLimit || '100', 10);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: resolved, limit: Number.isNaN(limit) ? 100 : limit }),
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

export default TreemapComponent;
