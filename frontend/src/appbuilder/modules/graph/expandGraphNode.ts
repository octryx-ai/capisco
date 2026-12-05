import type { TFunc } from '../../../utils/translateFunction';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { GraphNode, mergeGraphs } from './graphModel';

type Graph = ReturnType<typeof mergeGraphs>['graph'];

interface GraphExpansionDeps {
  editMode: boolean;
  props: Record<string, any>;
  datasetId: unknown;
  t: TFunc;
  setExpandNote: (note: string) => void;
  buildGraph: (rows: any[], primary: boolean) => Graph;
  graphRef: { current: Graph };
  expandCap: number;
  setExpansion: (update: (prev: Graph | null) => Graph) => void;
}

/** Loads the neighbourhood of a node with the expand query and merges it into the drawing, up to the node cap. */
export async function expandGraphNode(
  node: GraphNode,
  { editMode, props, datasetId, t, setExpandNote, buildGraph, graphRef, expandCap, setExpansion }: GraphExpansionDeps
) {
  if (editMode || !props.expandQuery || !datasetId) return;
  const values = { ...(props.edgeMode === 'evidence' ? {} : node.data), nodeId: node.id, nodeLabel: node.label, nodeGroup: node.group || '' };
  try {
    setExpandNote(t('widget.graph.expanding', { defaultValue: 'Loading the neighbourhood of {{label}} ...', label: node.label }));
    const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
      method: 'POST',
      headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ query: sqlFor(String(props.expandQuery), values) })
    });
    if (!resp.ok) throw new Error(t('widget.queryFailed', { defaultValue: 'The query failed (HTTP {{status}})', status: resp.status }));
    const payload = await resp.json();
    const extra = buildGraph(Array.isArray(payload?.rows) ? payload.rows : Array.isArray(payload?.data) ? payload.data : [], false);
    const current = graphRef.current;
    const result = mergeGraphs(current, extra, expandCap);
    setExpansion(prev => (prev ? mergeGraphs(prev, extra, Number.MAX_SAFE_INTEGER).graph : extra));
    setExpandNote(
      result.skippedNodes > 0
        ? t('widget.graph.expandCapped', {
            defaultValue: '{{added}} nodes added; {{skipped}} more not shown (limit {{max}} nodes).',
            added: result.addedNodes.length,
            skipped: result.skippedNodes,
            max: expandCap
          })
        : t('widget.graph.expanded', {
            defaultValue: '{{added}} nodes and {{edges}} edges added.',
            added: result.addedNodes.length,
            edges: result.addedEdges.length
          })
    );
  } catch (e) {
    setExpandNote(e instanceof Error ? e.message : String(e));
  }
}
