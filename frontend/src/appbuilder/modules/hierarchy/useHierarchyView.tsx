import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, MousePointerClick } from 'lucide-react';
import type { VizTheme } from '../../viz/theme';
import { MARKS, tabularNums } from '../../viz';
import type { LegendEntry, TableColumn } from '../../viz';
import { fieldLabel } from '../../utils/fieldLabels';
import { resolveI18n } from '../../utils/textResolve';
import {
  categoryColor,
  emitPoint,
  fieldOr,
  formatOf,
  hierarchyColumns,
  labelOf,
  listOf,
  mixColor,
  useCrossHighlight,
  useWidgetRows,
  valueText,
  vizOptions,
  MUTED_OPACITY
} from '../vizkit';
import type { VizOptions } from '../vizkit';
import { OTHER_ID, ancestry, buildTree, findNode, leafRows, pointOf } from './hierarchyModel';
import type { HNode, Tree } from './hierarchyModel';
import { useGrowsWithContent } from '../../components/canvas/flowSizing';

/**
 * Everything sunburst and partition share - data, tree, zoom focus, colours, breadcrumb, tooltip text,
 * table twin and the click. The two widgets only draw the geometry.
 */
export const HIERARCHY_SAMPLE = [
  ['North', 'Electronics', 'Laptops', 420],
  ['North', 'Electronics', 'Phones', 310],
  ['North', 'Home', 'Furniture', 260],
  ['North', 'Home', 'Kitchen', 120],
  ['North', 'Sports', 'Bikes', 180],
  ['South', 'Home', 'Furniture', 380],
  ['South', 'Sports', 'Bikes', 240],
  ['South', 'Sports', 'Shoes', 90],
  ['South', 'Electronics', 'Laptops', 150],
  ['East', 'Books', 'Fiction', 330],
  ['East', 'Home', 'Kitchen', 110],
  ['West', 'Home', 'Furniture', 210],
  ['West', 'Sports', 'Bikes', 160],
  ['West', 'Books', 'Fiction', 140],
  ['Central', 'Electronics', 'Phones', 95]
].map(([region, category, product, revenue]) => ({ region, category, product, revenue }));

/** Drawing height without a fixed tile height: chartHeight in px, else the default. */
export const DEFAULT_PLOT_HEIGHT = 280;
export const plotHeightOf = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 80 ? Math.round(n) : DEFAULT_PLOT_HEIGHT;
};

export interface HierarchyView {
  t: (k: string, o?: any) => string;
  /** minimum height of the drawing in a tile that grows with its content (else 0: the tile decides) */
  plotMinHeight: number;
  opts: VizOptions;
  tree: Tree;
  focus: HNode;
  setFocus: (node: HNode) => void;
  colorOf: (node: HNode) => string;
  /** cross-filter set by this widget: 1 for the chosen branch (and its ancestors), muted for the rest */
  nodeOpacity: (node: HNode) => number;
  onNodeClick: (node: HNode) => void;
  /** clickable at all (zoom or point) */
  clickable: (node: HNode) => boolean;
  tooltip: (node: HNode) => React.ReactNode;
  breadcrumb: React.ReactNode;
  legend: LegendEntry[];
  tableColumns: TableColumn[];
  tableRows: any[];
  exportRows: any[];
  notes: string[];
  title: string;
  subtitle: string;
  loading: boolean;
  error: string | null;
  empty: boolean;
  emptyText?: string;
  format: string;
}

export const useHierarchyView = (
  component: any,
  editMode: boolean,
  pageId: number | undefined,
  theme: VizTheme,
  chartType: string,
  defaultTitle: string
): HierarchyView => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const opts = vizOptions(props);
  const growsWithContent = useGrowsWithContent();
  const plotMinHeight = growsWithContent && !component.gridHeight ? plotHeightOf(props.chartHeight) : 0;
  const data = useWidgetRows(component, editMode, HIERARCHY_SAMPLE);
  const configured = listOf(props.levelFields);
  const levels = (configured.length ? configured : data.sample ? ['region', 'category', 'product'] : hierarchyColumns(data.columns)).slice(0, 4);
  const valueField = fieldOr(props.valueField, data.columns, 'metric', 0, data.sample ? 'revenue' : '');
  const format = formatOf(data.columns, valueField, props.valueFormat);
  const otherLabel = t('widget.hierarchy.other', { defaultValue: 'Other' });
  const tree = useMemo(() => buildTree(data.rows, levels, valueField, otherLabel), [data.rows, levels.join(','), valueField, otherLabel]);

  const [focusId, setFocusId] = useState('');
  useEffect(() => {
    setFocusId('');
  }, [tree]);
  const focus = findNode(tree.root, focusId);

  const tops = useMemo(() => tree.root.children.map(c => c.name), [tree]);
  const colorOf = (node: HNode): string => {
    const base = node.top === OTHER_ID ? theme.deemphasis : categoryColor(theme, node.top, Math.max(0, tops.indexOf(node.top)), opts.stableColors, pageId);
    return node.depth <= 1 ? base : mixColor(base, theme.surface, Math.min(0.6, (node.depth - 1) * 0.24));
  };

  const highlight = useCrossHighlight(component.id, props);
  const nodeOpacity = (node: HNode): number => {
    if (!highlight.active || node.depth === 0) return 1;
    if (node.other) return MUTED_OPACITY;
    const p = pointOf(node, levels);
    return highlight.opacity(p.x, p.groups);
  };

  const levelLabel = (i: number) => labelOf(data.columns, levels[i]) || fieldLabel(levels[i], t);
  const valueLabel = labelOf(data.columns, valueField) || fieldLabel(valueField, t) || t('widget.hierarchy.rows', { defaultValue: 'Rows' });

  const emitFor = (node: HNode) => {
    if (node.other || node.depth === 0) return;
    const p = pointOf(node, levels);
    const row: Record<string, unknown> = { [valueField || 'value']: node.value };
    node.raw.forEach((v, i) => {
      row[levels[i]] = v;
    });
    emitPoint(opts, {
      componentId: component.id,
      pageId,
      queryName: props.queryName,
      chartType,
      x: p.x,
      groups: p.groups,
      value: node.value,
      series: { key: valueField, label: valueLabel },
      row
    });
  };
  const onNodeClick = (node: HNode) => {
    if (node.children.length > 0) setFocusId(node.id);
    else emitFor(node);
  };
  const clickable = (node: HNode) => node.children.length > 0 || (!!opts.pointClick && !node.other);

  const share = (part: number, whole: number) => (whole > 0 ? valueText(part / whole, 'percent') : '-');
  const tooltip = (node: HNode) => (
    <>
      <div style={{ color: theme.ink.secondary, marginBottom: 3 }}>
        {ancestry(node)
          .slice(1)
          .map(n => n.name)
          .join(' › ')}
      </div>
      <div style={tabularNums}>
        <strong>{valueText(node.value, format)}</strong> {valueLabel}
      </div>
      {node.parent && node.parent.depth > 0 && (
        <div style={{ color: theme.ink.muted, ...tabularNums }}>
          {t('widget.hierarchy.ofParent', { defaultValue: '{{share}} of {{parent}}', share: share(node.value, node.parent.value), parent: node.parent.name })}
        </div>
      )}
      <div style={{ color: theme.ink.muted, ...tabularNums }}>
        {t('widget.hierarchy.ofTotal', { defaultValue: '{{share}} of the total', share: share(node.value, tree.root.value) })}
      </div>
      {node.children.length > 0 && (
        <div style={{ color: theme.ink.muted, marginTop: 3 }}>{t('widget.hierarchy.clickZoom', { defaultValue: 'Click to open this branch' })}</div>
      )}
    </>
  );

  const path = ancestry(focus);
  const crumbStyle: React.CSSProperties = {
    background: 'transparent',
    border: 'none',
    padding: '2px 4px',
    minHeight: MARKS.hitTarget,
    cursor: 'pointer',
    color: theme.ink.secondary,
    fontSize: '11px',
    fontFamily: 'inherit',
    borderRadius: 'var(--apb-radius-sm)'
  };
  const breadcrumb = (
    <nav
      aria-label={t('widget.hierarchy.path', { defaultValue: 'Path' })}
      style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2, fontSize: '11px', minHeight: MARKS.hitTarget }}
    >
      {path.map((n, i) => {
        const last = i === path.length - 1;
        const text = i === 0 ? t('widget.hierarchy.all', { defaultValue: 'All' }) : n.name;
        return (
          <React.Fragment key={n.id || 'root'}>
            {i > 0 && <ChevronRight size={12} aria-hidden="true" color={theme.ink.muted} />}
            {last ? (
              <span aria-current="location" style={{ ...crumbStyle, cursor: 'default', color: theme.ink.primary, fontWeight: 600 }}>
                {text}
              </span>
            ) : (
              <button type="button" style={crumbStyle} onClick={() => setFocusId(n.id)}>
                {text}
              </button>
            )}
          </React.Fragment>
        );
      })}
      {opts.pointClick && focus.depth > 0 && (
        <button
          type="button"
          onClick={() => emitFor(focus)}
          title={t('widget.hierarchy.pointBranchHint', { defaultValue: 'Send this branch as the clicked point' })}
          style={{ ...crumbStyle, display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 6, border: `1px solid ${theme.grid}` }}
        >
          <MousePointerClick size={12} aria-hidden="true" />
          {opts.pointClick === 'drill'
            ? t('widget.hierarchy.showRows', { defaultValue: 'Rows of this branch' })
            : t('widget.hierarchy.selectBranch', { defaultValue: 'Select this branch' })}
        </button>
      )}
    </nav>
  );

  const legend: LegendEntry[] = tree.root.children.slice(0, 8).map(c => ({ label: c.name, color: colorOf(c) }));
  const tableColumns: TableColumn[] = [
    ...levels.map((l, i) => ({ key: l, label: levelLabel(i), align: 'left' as const })),
    { key: '__value', label: valueLabel }
  ];
  const exportRows = useMemo(() => leafRows(tree.root, levels), [tree]);
  const tableRows = useMemo(() => exportRows.map(r => ({ ...r, __value: valueText(r.__value, format) })), [exportRows, format]);

  const notes: string[] = [];
  if (tree.skipped > 0) notes.push(t('widget.hierarchy.skipped', { defaultValue: '{{n}} rows without a positive value were skipped.', n: tree.skipped }));
  if (configured.length > 4) notes.push(t('widget.hierarchy.levelsCut', { defaultValue: 'At most four levels are drawn.' }));
  if (data.truncated) notes.push(t('widget.hierarchy.truncated', { defaultValue: 'The query was cut at its row limit - the totals are incomplete.' }));

  return {
    t,
    plotMinHeight,
    opts,
    tree,
    focus,
    setFocus: n => setFocusId(n.id),
    colorOf,
    nodeOpacity,
    onNodeClick,
    clickable,
    tooltip,
    breadcrumb,
    legend,
    tableColumns,
    tableRows,
    exportRows,
    notes,
    title: resolveI18n(component.content, t) || defaultTitle,
    subtitle: [
      levels.map((_, i) => levelLabel(i)).join(' › '),
      `${t('widget.totalOf', { defaultValue: 'Total {{value}}', value: valueText(tree.root.value, format) })}`
    ]
      .filter(Boolean)
      .join(' · '),
    loading: data.loading,
    error: data.error,
    empty: tree.root.children.length === 0 && !data.loading,
    emptyText:
      levels.length === 0
        ? t('widget.hierarchy.noLevels', { defaultValue: 'No level columns (levelFields) configured' })
        : resolveI18n(props.emptyText, t) || undefined,
    format
  };
};
