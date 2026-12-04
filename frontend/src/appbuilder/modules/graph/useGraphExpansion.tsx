import type { MappingItemDto } from '../../services/MappingListService';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GraphData, limitEdges, mergeGraphs } from './graphModel';
import { GraphViewerState } from './GraphControls';
import { bundleGraph } from './graphBundles';

export const EMPTY_SET: ReadonlySet<string> = new Set<string>();

interface UseGraphExpansionOptions {
  rawGraph: GraphData;
  viewer: GraphViewerState;
  bundleTypes: string[];
  bundleConfig: { types: string[]; min: number; keep: Set<string> };
  props: Record<string, any>;
  maxNodes: number;
  groupReferences: MappingItemDto[];
}

export function useGraphExpansion({ rawGraph, viewer, bundleTypes, bundleConfig, props, maxNodes, groupReferences }: UseGraphExpansionOptions) {
  const baseGraph: GraphData = useMemo(() => limitEdges(rawGraph, viewer.maxEdges), [rawGraph, viewer.maxEdges]);
  // The drawing is built for the data with every bundle closed; opening one only adds to the live drawing
  const closedBase: GraphData = useMemo(
    () => (bundleTypes.length ? bundleGraph(baseGraph, bundleConfig).graph : baseGraph),
    [baseGraph, bundleConfig, bundleTypes.length]
  );

  // Expansions (double-click): added to the drawing, dropped when the data changes
  const [expansion, setExpansion] = useState<GraphData | null>(null);
  const [expandNote, setExpandNote] = useState('');
  useEffect(() => {
    setExpansion(null);
    setExpandNote('');
  }, [baseGraph]);
  const expandCap = Math.max(2, Math.min(5000, parseInt(String(props.expandMaxNodes || ''), 10) || Math.max(maxNodes, 500)));
  // Bundles the viewer opened (a click on "+12 ..."): for this data only
  const [opened, setOpened] = useState<{ base: GraphData | null; ids: ReadonlySet<string> }>({ base: null, ids: EMPTY_SET });
  const openIds = opened.base === baseGraph ? opened.ids : EMPTY_SET;
  const openBundle = useCallback(
    (id: string) => setOpened(prev => ({ base: baseGraph, ids: new Set([...(prev.base === baseGraph ? prev.ids : []), id]) })),
    [baseGraph]
  );
  const openBundleRef = useRef(openBundle);
  openBundleRef.current = openBundle;
  const graph: GraphData = useMemo(() => {
    const full = expansion ? mergeGraphs(baseGraph, expansion, expandCap).graph : baseGraph;
    return bundleTypes.length ? bundleGraph(full, { ...bundleConfig, open: openIds }).graph : full;
  }, [baseGraph, expansion, expandCap, bundleConfig, openIds, bundleTypes.length]);
  const graphRef = useRef(graph);
  graphRef.current = graph;
  const lookup = useMemo(
    () => ({
      nodes: new Map(graph.nodes.map(n => [n.id, n] as const)),
      edges: new Map(graph.edges.map(e => [e.id, e] as const))
    }),
    [graph]
  );
  const lookupRef = useRef(lookup);
  lookupRef.current = lookup;
  const groupReferencesRef = useRef(groupReferences);
  groupReferencesRef.current = groupReferences;

  return {
    graph,
    setExpandNote,
    graphRef,
    expandCap,
    setExpansion,
    baseGraph,
    closedBase,
    openBundleRef,
    lookupRef,
    groupReferencesRef,
    openBundle,
    lookup,
    expandNote
  };
}
