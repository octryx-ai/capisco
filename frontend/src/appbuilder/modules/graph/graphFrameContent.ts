import type { TFunc } from '../../../utils/translateFunction';
import type { LegendEntry, TableColumn } from '../../viz/ChartFrame';
import type { VizTheme } from '../../viz/theme';
import { formatNumber } from '../../viz/format';
import { resolveI18n } from '../../utils/textResolve';
import type { GraphEdge, GraphNode } from './graphModel';
import { graphGroupReference } from './graphGroups';
import { edgeColor } from './graphVisuals';
import { fillTone, strokeTone } from './graphPresets';
import { nodeCaption } from './graphModel';
import type { FindableNode } from './GraphControls';
import { graphLegendTone } from './GraphLegendChips';
import { inheritedTypeOf } from './graphCategoryColors';

interface GraphLegendInput {
  groups: string[];
  groupColor: (group: string) => string;
  groupReferences: Parameters<typeof graphGroupReference>[1];
  t: TFunc;
  edgeColorField: unknown;
  edges: GraphEdge[];
  edgeColors: Parameters<typeof edgeColor>[1];
  edgeOrder: string[];
  edgeColorItems: Parameters<typeof edgeColor>[3];
  preset: string;
  theme: Pick<VizTheme, 'mode'>;
  typeCounts: Map<string, number>;
}

/** The frame legend of the graph: node types in their drawn colour with counts, then the edge colour values. */
export function graphLegendEntries({
  groups,
  groupColor,
  groupReferences,
  t,
  edgeColorField,
  edges,
  edgeColors,
  edgeOrder,
  edgeColorItems,
  preset,
  theme,
  typeCounts
}: GraphLegendInput): LegendEntry[] {
  const entries: LegendEntry[] = groups.map(g => {
    const reference = graphGroupReference(g, groupReferences);
    const raw = groupColor(g);
    // The legend shows the colour the nodes are drawn in (toned for the styles)
    const color = preset === 'classic' ? raw : preset === 'solid' ? fillTone(raw, theme.mode) : strokeTone(raw, theme.mode);
    return { label: reference.controlled ? resolveI18n(reference.label, t) : g, color, value: formatNumber(typeCounts.get(g) ?? 0, 0) } as LegendEntry;
  });
  // Edge colour values explain themselves in the legend
  if (edgeColorField) {
    const seen = new Set<string>();
    edges.forEach(e => (e.colorValues || []).forEach(v => seen.add(v)));
    const ordered = edgeOrder.length ? edgeOrder : edgeColorItems.map(i => String(i.sourceValue || '').toLowerCase());
    Array.from(seen)
      .sort((a, b) => ordered.indexOf(a.toLowerCase()) - ordered.indexOf(b.toLowerCase()))
      .forEach(v => {
        const color = edgeColor({ id: '', source: '', target: '', data: {}, colorValues: [v] } as GraphEdge, edgeColors, edgeOrder, edgeColorItems);
        const item = edgeColorItems.find(i => String(i.sourceValue || '').toLowerCase() === v.toLowerCase());
        // A value that is also a node type and inherits its colour is listed once, as the type
        if (inheritedTypeOf(v, groups, color, groupColor)) return;
        if (color) entries.push({ label: item ? resolveI18n(item.textValue || item.displayValue || v, t) : v, color });
      });
  }
  return entries;
}

/** The table twin of the graph: one row per edge. */
export function graphEdgeTable(
  graph: { edges: GraphEdge[] },
  t: TFunc
): { columns: TableColumn[]; rows: { source: string; target: string; label: string; weight: number }[] } {
  const columns: TableColumn[] = [
    { key: 'source', label: t('widget.from', { defaultValue: 'From' }), align: 'left' },
    { key: 'target', label: t('widget.to', { defaultValue: 'To' }), align: 'left' },
    { key: 'label', label: t('widget.graph.relation', { defaultValue: 'Relation' }), align: 'left' },
    { key: 'weight', label: t('widget.graph.weight', { defaultValue: 'Weight' }), format: 'decimal' }
  ];
  const rows = graph.edges.map(e => ({ source: e.source, target: e.target, label: e.label || '-', weight: e.weight ?? 1 }));
  return { columns, rows };
}

/** The frame summary: node, edge and type counts. */
export function graphSubtitle(graph: { nodes: GraphNode[]; edges: GraphEdge[] }, groups: string[], t: TFunc): string {
  return [
    t('widget.nodeCount', { defaultValue: '{{n}} nodes', n: formatNumber(graph.nodes.length, 0) }),
    t('widget.edgeCount', { defaultValue: '{{n}} edges', n: formatNumber(graph.edges.length, 0) }),
    groups.length > 0 ? t('widget.graph.typeCount', { defaultValue: '{{n}} types', n: groups.length }) : null
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The nodes the find box offers, bundle members included, with the colour and type their legend chip shows. */
export function graphFindableNodes(
  nodes: GraphNode[],
  groupColor: (group: string) => string,
  typeLabel: (group?: string) => string,
  preset: string,
  theme: Pick<VizTheme, 'mode'>
): FindableNode[] {
  return nodes.flatMap(n =>
    n.bundle
      ? n.bundle.members.map((id, i) => ({
          id,
          label: n.bundle!.labels[i] || id,
          group: n.group,
          color: graphLegendTone(preset, theme, groupColor(n.group)),
          typeLabel: typeLabel(n.group)
        }))
      : [{ id: n.id, label: nodeCaption(n), group: n.group, color: graphLegendTone(preset, theme, groupColor(n.group)), typeLabel: typeLabel(n.group) }]
  );
}
