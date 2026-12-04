import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Treemap, ResponsiveContainer, Tooltip } from 'recharts';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { usePageQuery } from '../../hooks/usePageData';
import { resolveI18n } from '../../utils/textResolve';
import {
  ChartFrame,
  tooltipStyle,
  useVizTheme,
  MARKS,
  seriesColor,
  sequentialStep,
  inkOnFill,
  formatNumber,
  formatPercent,
  toNumber,
  tabularNums
} from '../../viz';
import type { LegendEntry, TableColumn } from '../../viz';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { fieldLabel } from '../../utils/fieldLabels';
import { uiLocale } from '../../../utils/intlLocale';

/**
 * Treemap for shares of a whole (recharts Treemap, one hierarchy level). Colour: - With groupField the
 * groups are nominal categories - fixed categorical slots, colour index from the alphabetically sorted
 * group list, so that a filter does not recolour the surviving groups.
 */

const GROUP_CEILING = 8;
/** Opaque token for the bundled rest; the word comes from the translation. */
const OTHER = '__other__';
/** Minimum size of a tile for a direct label. */
const LABEL_MIN_W = 56;
const LABEL_MIN_H = 30;
/** From this height on, the value line fits as well. */
const VALUE_MIN_H = 46;

interface Leaf {
  label: string;
  value: number;
  group: string;
  fill: string;
}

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
  const { x, y, width, height, depth, theme, hasGroups } = props;
  const leafDepth = hasGroups ? 2 : 1;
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
  total: number;
}> = ({ active, node, theme, groupField, valueField, total }) => {
  const { t } = useTranslation();
  if (!active || !node) return null;
  const v = toNumber(node.value);
  return (
    <div style={tooltipStyle(theme)}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
        <span style={{ width: 8, height: 8, borderRadius: 'var(--apb-radius-sm)', background: node.fill || theme.deemphasis }} />
        <span style={{ color: theme.ink.secondary }}>{String(node.name ?? '-')}</span>
      </div>
      {groupField && node.group && (
        <div style={{ color: theme.ink.secondary }}>
          {fieldLabel(groupField, t)}: {node.group === OTHER ? t('widget.otherCategory', { defaultValue: 'Other' }) : node.group}
        </div>
      )}
      <div style={tabularNums}>
        {fieldLabel(valueField, t)}: {v === null ? '-' : formatNumber(v, Number.isInteger(v) ? 0 : 2)}
      </div>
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

  const labelField = props.labelField || 'name';
  const groupField = props.groupField || '';
  const dataLimit = Math.max(1, parseInt(props.dataLimit || '100', 10) || 100);

  const { rows, loading, error } = useWidgetRows(component, editMode, SAMPLE_DATA);
  const valueField = props.valueField || 'value';

  // ---------------------------------------------------------------- Preparation
  const prepared = useMemo(() => {
    // Only positive values can be drawn as an area
    const valid: Array<{ label: string; value: number; group: string }> = [];
    let invalid = 0;
    rows.forEach(r => {
      const v = toNumber(r?.[valueField]);
      if (v === null || v <= 0) {
        if (r !== null && r !== undefined) invalid += 1;
        return;
      }
      valid.push({
        label: String(r?.[labelField] ?? '-'),
        value: v,
        group: groupField ? String(r?.[groupField] ?? '-') : ''
      });
    });
    const total = valid.reduce((s, e) => s + e.value, 0);

    // Truncation: the largest tiles remain - small remainders would only
    // become unreadable slivers
    const sorted = [...valid].sort((a, b) => b.value - a.value);
    const shownRaw = sorted.slice(0, dataLimit);
    const droppedLeaves = sorted.length - shownRaw.length;

    // Groups: the eight with the highest values stay separate, the rest is
    // bundled as "other". Selection by sum, but the COLOUR by alphabetical
    // order - rank must not shift a colour.
    let colorOrder: string[] = [];
    let droppedGroups = 0;
    let leaves: Leaf[];
    if (groupField) {
      const sums = new Map<string, number>();
      shownRaw.forEach(e => sums.set(e.group, (sums.get(e.group) || 0) + e.value));
      const ranked = Array.from(sums.entries()).sort((a, b) => b[1] - a[1]);
      const kept = new Set(ranked.slice(0, GROUP_CEILING).map(([name]) => name));
      droppedGroups = ranked.length - kept.size;
      colorOrder = Array.from(kept).sort((a, b) => a.localeCompare(b, uiLocale()));
      leaves = shownRaw.map(e => {
        const group = kept.has(e.group) ? e.group : OTHER;
        const idx = colorOrder.indexOf(group);
        return { ...e, group, fill: group === OTHER ? theme.deemphasis : seriesColor(theme, idx < 0 ? 0 : idx) };
      });
    } else {
      const max = shownRaw.length > 0 ? shownRaw[0].value : 1;
      leaves = shownRaw.map(e => ({ ...e, fill: sequentialStep(theme, e.value / (max || 1)) }));
    }

    // Data shape for recharts: with a group, one hierarchy level (children per
    // group), otherwise flat
    let data: any[];
    if (groupField) {
      const byGroup = new Map<string, Leaf[]>();
      leaves.forEach(l => {
        const arr = byGroup.get(l.group) || [];
        arr.push(l);
        byGroup.set(l.group, arr);
      });
      const groupNames = [...colorOrder.filter(g => byGroup.has(g)), ...(byGroup.has(OTHER) ? [OTHER] : [])];
      data = groupNames.map(g => ({
        name: g,
        children: (byGroup.get(g) || []).map(l => ({ name: l.label, value: l.value, group: l.group, fill: l.fill }))
      }));
    } else {
      data = leaves.map(l => ({ name: l.label, value: l.value, fill: l.fill }));
    }

    return { leaves, data, total, colorOrder, droppedLeaves, droppedGroups, invalid };
  }, [rows, labelField, valueField, groupField, dataLimit, theme]);

  // ---------------------------------------------------------------- Frame details
  const legend: LegendEntry[] = useMemo(() => {
    if (!groupField) return [];
    const names = [...prepared.colorOrder];
    if (prepared.leaves.some(l => l.group === OTHER)) names.push(OTHER);
    return names.map(name => {
      const idx = prepared.colorOrder.indexOf(name);
      return { label: name === OTHER ? otherLabel : name, color: name === OTHER ? theme.deemphasis : seriesColor(theme, idx < 0 ? 0 : idx) };
    });
  }, [groupField, prepared.colorOrder, prepared.leaves, theme, otherLabel]);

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
    ...(groupField ? [{ key: 'group', label: fieldLabel(groupField, t), align: 'left' as const }] : []),
    { key: 'value', label: fieldLabel(valueField, t), align: 'right' },
    { key: 'share', label: t('widget.share', { defaultValue: 'Share' }), align: 'right', format: 'percent' }
  ];
  const tableRows = useMemo(
    () =>
      prepared.leaves.map(l => ({
        label: l.label,
        group: l.group === OTHER ? otherLabel : l.group,
        value: l.value,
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
        subtitle={subtitleParts.join(' · ')}
        legend={legend}
        loading={loading}
        error={error}
        empty={prepared.leaves.length === 0 && !loading}
        emptyText={t('widget.noUsableValues', { defaultValue: 'No usable values' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <ResponsiveContainer width="100%" height="100%">
          <Treemap
            data={prepared.data}
            dataKey="value"
            nameKey="name"
            isAnimationActive={false}
            content={<TreemapTile theme={theme} hasGroups={!!groupField} />}
          >
            <Tooltip
              content={(tp: any) => (
                <TreemapTooltip
                  active={!!tp?.active}
                  node={tp?.payload?.[0]?.payload}
                  theme={theme}
                  groupField={groupField}
                  valueField={valueField}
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
