import { useCallback, useMemo } from 'react';
import type { GraphEdge, GraphNode } from './graphModel';
import { edgeColorValue } from './graphVisuals';
import { EMPTY_SET } from './useGraphExpansion';

interface GraphOutcomeInput {
  graph: { nodes: GraphNode[]; edges: GraphEdge[] };
  edgeOrder: string[];
  edgeColorItems: Array<{ sourceValue?: unknown }>;
  edgeColorField: unknown;
  hiddenOutcomes: ReadonlySet<string>;
}

/** Legend counts of the graph: nodes per type, drawn edges per outcome (edge colour value), and the edges hidden by outcome chips. */
export function useGraphOutcomes({ graph, edgeOrder, edgeColorItems, edgeColorField, hiddenOutcomes }: GraphOutcomeInput) {
  const outcomeOrder = useMemo(
    () => (edgeOrder.length ? edgeOrder : edgeColorItems.map(i => String(i.sourceValue || '').toLowerCase())),
    [edgeOrder, edgeColorItems]
  );
  const outcomeOf = useCallback(
    (e: GraphEdge) => {
      const v = edgeColorValue(e.colorValues || [], outcomeOrder);
      return v === undefined ? '' : String(v).toLowerCase();
    },
    [outcomeOrder]
  );
  const typeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    graph.nodes.forEach(n => {
      if (n.group) counts.set(n.group, (counts.get(n.group) ?? 0) + (n.bundle?.count ?? 1));
    });
    return counts;
  }, [graph.nodes]);
  const outcomes = useMemo(() => {
    if (!edgeColorField) return [] as Array<{ key: string; value: string; count: number }>;
    const seen = new Map<string, { key: string; value: string; count: number }>();
    graph.edges.forEach(e => {
      const key = outcomeOf(e);
      if (!key) return;
      const entry = seen.get(key) || { key, value: edgeColorValue(e.colorValues || [], outcomeOrder) || key, count: 0 };
      // Drawn connections (a bundle's merged edge counts once, like in the subtitle)
      entry.count += 1;
      seen.set(key, entry);
    });
    return [...seen.values()].sort((a, b) => outcomeOrder.indexOf(a.key) - outcomeOrder.indexOf(b.key));
  }, [graph.edges, outcomeOf, outcomeOrder, edgeColorField]);
  const hiddenEdgeIds = useMemo(
    () => (hiddenOutcomes.size === 0 ? EMPTY_SET : new Set(graph.edges.filter(e => hiddenOutcomes.has(outcomeOf(e))).map(e => e.id))),
    [graph.edges, hiddenOutcomes, outcomeOf]
  );
  return { outcomeOf, typeCounts, outcomes, hiddenEdgeIds };
}
