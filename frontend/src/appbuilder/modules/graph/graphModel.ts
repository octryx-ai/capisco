/** Building a graph from query results. Two input forms: 1. */

import { uiLocale } from '../../../utils/intlLocale';

export interface GraphNode {
  id: string;
  label: string;
  /** Group used for colouring (e.g. the node type). */
  group?: string;
  /** Number of incident edges - the basis for the node size. */
  degree: number;
  /** Original data for the tooltip and the selection. */
  data: Record<string, any>;
  /** In which column the node stood in the row kept as `data` (edge lists). */
  side?: 'source' | 'target';
  /**
   * Named node values (icon, badge, highlight ...) read through
   * EdgeListConfig.nodeAttributes: the first non-empty value over all rows.
   */
  attrs?: Record<string, string>;
  /** A bundle of look-alike leaves (graphBundles.ts): how many, and who. */
  bundle?: { count: number; members: string[]; labels: string[] };
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  weight?: number;
  /** Line style of the drawn edge (edgeStyleField); absent = solid. */
  lineStyle?: EdgeLineStyle;
  data: Record<string, any>;
  /** Values of the colour column over the merged rows (edgeColorField), distinct, in order. */
  colorValues?: string[];
  /** Sum of the caption column over the merged rows when it is numeric (amount captions). */
  labelSum?: number;
  /** Currency of the caption (edgeCurrencyField), from the first row. */
  currency?: string;
}

export type EdgeLineStyle = 'solid' | 'dashed' | 'dotted';

/** Per-row edge style value -> cytoscape line-style; anything unknown is solid. */
export const edgeLineStyle = (value: unknown): EdgeLineStyle => {
  const v = String(agScalar(value) ?? '').trim().toLowerCase();
  return v === 'dashed' || v === 'dotted' ? v : 'solid';
};

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** How many edges the source delivered (before any truncation). */
  totalEdges: number;
  truncated: boolean;
}

export interface EdgeListConfig {
  sourceField: string;
  targetField: string;
  sourceLabelField?: string;
  targetLabelField?: string;
  sourceGroupField?: string;
  targetGroupField?: string;
  edgeLabelField?: string;
  /** Column with 'solid' | 'dashed' | 'dotted' per row (e.g. dashed = planned connection). */
  edgeStyleField?: string;
  weightField?: string;
  /** Evidence mode keeps every delivered relationship, including parallel edges. */
  edgeMode?: 'aggregate' | 'evidence';
  /** Upper bound on the node count; above it, truncation is by degree. */
  maxNodes?: number;
  /** Node values to collect, by name: the column to read when the node is the source / the target. */
  nodeAttributes?: Record<string, { source?: string; target?: string }>;
  /** Column whose values colour the edge (through a mapping in the widget). */
  edgeColorField?: string;
  /** Column with the currency of the caption amount. */
  edgeCurrencyField?: string;
}

/**
 * agtype values do not arrive through the dataset API as strings but as a Jackson-serialised PGobject:
 * {"type":"agtype","value":"\"node_100\"","null":false} or {"value":"{...}::vertex",...}. Recorded against
 * a real AGE installation.
 */
const agScalar = (raw: any): any => {
  if (
    raw && typeof raw === 'object' && !Array.isArray(raw) &&
    'value' in raw && ('type' in raw || 'null' in raw)
  ) {
    if (raw.null === true || raw.value === null || raw.value === undefined) return null;
    if (typeof raw.value === 'string') {
      const text = raw.value.replace(/::(vertex|edge|path)\s*$/, '').trim();
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    }
    return raw.value;
  }
  return raw;
};

const asText = (value: any): string => {
  const v = agScalar(value);
  return v === null || v === undefined ? '' : String(v);
};

/**
 * The first non-empty value of a column list ("email,network,address"): one attribute column per kind of node, so a
 * node of each kind finds its own value in the same edge list.
 */
export const firstText = (row: any, columns: string): string => {
  for (const column of String(columns).split(',')) {
    const name = column.trim();
    const value = name ? asText(row?.[name]).trim() : '';
    if (value) return value;
  }
  return '';
};

const toNum = (value: any): number | undefined => {
  const v = agScalar(value);
  if (v === null || v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

/**
 * Graph from an edge list. Multiple edges between the same nodes are condensed into ONE edge and their
 * weights added - otherwise thousands of identical lines lie on top of each other in dense networks and the
 * picture becomes unreadable.
 */
export const buildGraphFromEdgeList = (rows: any[], config: EdgeListConfig): GraphData => {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const total = Array.isArray(rows) ? rows.length : 0;

  const attributeNames = Object.keys(config.nodeAttributes || {});
  const collect = (node: GraphNode, side: 'source' | 'target', row: any) => {
    attributeNames.forEach((name) => {
      if (node.attrs?.[name]) return;
      const column = config.nodeAttributes![name]?.[side];
      const value = column ? firstText(row, column) : '';
      if (value) (node.attrs ||= {})[name] = value;
    });
  };
  const touchNode = (id: string, label: string, group: string | undefined, row: any, side: 'source' | 'target') => {
    if (!id) return;
    const existing = nodes.get(id);
    if (existing) {
      existing.degree += 1;
      if (!existing.label && label) existing.label = label;
      if (!existing.group && group) existing.group = group;
      collect(existing, side, row);
      return;
    }
    const node: GraphNode = { id, label: label || id, group, degree: 1, data: row, side };
    collect(node, side, row);
    nodes.set(id, node);
  };

  (rows || []).forEach((row, i) => {
    const source = asText(row?.[config.sourceField]);
    const target = asText(row?.[config.targetField]);
    if (!source || !target) return;

    touchNode(
      source,
      config.sourceLabelField ? asText(row[config.sourceLabelField]) : source,
      config.sourceGroupField ? asText(row[config.sourceGroupField]) : undefined,
      row,
      'source'
    );
    touchNode(
      target,
      config.targetLabelField ? asText(row[config.targetLabelField]) : target,
      config.targetGroupField ? asText(row[config.targetGroupField]) : undefined,
      row,
      'target'
    );

    // JSON tuples avoid collisions when an identifier itself contains "->".
    const key = JSON.stringify(config.edgeMode === 'evidence' ? [source, target, i] : [source, target]);
    const weight = config.weightField ? toNum(row[config.weightField]) : undefined;
    const colorValue = config.edgeColorField ? asText(row[config.edgeColorField]).trim() : '';
    const labelNumber = config.edgeLabelField ? toNum(row[config.edgeLabelField]) : undefined;
    const existing = edges.get(key);
    if (existing) {
      if (weight !== undefined) existing.weight = (existing.weight ?? 0) + weight;
      else existing.weight = (existing.weight ?? 1) + 1;
      if (colorValue && existing.colorValues && !existing.colorValues.includes(colorValue)) existing.colorValues.push(colorValue);
      if (labelNumber !== undefined && existing.labelSum !== undefined) existing.labelSum += labelNumber;
      return;
    }
    const currency = config.edgeCurrencyField ? asText(row[config.edgeCurrencyField]).trim() : '';
    edges.set(key, {
      id: `edge:${key}`,
      source,
      target,
      label: config.edgeLabelField ? asText(row[config.edgeLabelField]) : undefined,
      weight: weight ?? 1,
      ...(config.edgeStyleField ? { lineStyle: edgeLineStyle(row[config.edgeStyleField]) } : {}),
      ...(config.edgeColorField ? { colorValues: colorValue ? [colorValue] : [] } : {}),
      ...(labelNumber !== undefined ? { labelSum: labelNumber } : {}),
      ...(currency ? { currency } : {}),
      data: row
    });
  });

  return capNodes(Array.from(nodes.values()), Array.from(edges.values()), total, config.maxNodes);
};

/**
 * Graph from AGE results (agtype). Expects rows whose columns contain objects with "id", "label" and
 * "properties"; edges additionally with "start_id"/"end_id".
 */
export const buildGraphFromAgtype = (
  rows: any[],
  maxNodes?: number,
  nodeAttributes?: EdgeListConfig['nodeAttributes']
): GraphData => {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  let seenEdges = 0;

  const parse = (value: any): any => {
    const unwrapped = agScalar(value);
    if (unwrapped === null || unwrapped === undefined) return null;
    if (typeof unwrapped === 'object') return unwrapped;
    const text = String(unwrapped).replace(/::(vertex|edge|path)\s*$/, '').trim();
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  };

  const handle = (raw: any) => {
    const obj = parse(raw);
    if (!obj) return;
    if (Array.isArray(obj)) {
      obj.forEach(handle);
      return;
    }
    const id = obj.id !== undefined ? String(obj.id) : '';
    const props = obj.properties && typeof obj.properties === 'object' ? obj.properties : {};

    if (obj.start_id !== undefined && obj.end_id !== undefined) {
      seenEdges += 1;
      const source = String(obj.start_id);
      const target = String(obj.end_id);
      const key = id || `${source}->${target}`;
      if (!edges.has(key)) {
        edges.set(key, {
          id: key,
          source,
          target,
          label: obj.label ? String(obj.label) : undefined,
          weight: toNum(props.weight) ?? 1,
          data: props
        });
      }
      return;
    }

    if (id) {
      const label = props.name ?? props.title ?? props.label ?? obj.label ?? id;
      if (!nodes.has(id)) {
        // AGE nodes have no side: an attribute reads its source column from the properties.
        const attrs: Record<string, string> = {};
        Object.entries(nodeAttributes || {}).forEach(([name, cols]) => {
          const column = cols?.source || cols?.target;
          const value = column ? asText(props[column]).trim() : '';
          if (value) attrs[name] = value;
        });
        nodes.set(id, {
          id,
          label: String(label),
          group: obj.label ? String(obj.label) : undefined,
          degree: 0,
          data: props,
          ...(Object.keys(attrs).length ? { attrs } : {})
        });
      }
    }
  };

  (rows || []).forEach((row) => {
    if (!row || typeof row !== 'object') return;
    Object.values(row).forEach(handle);
  });

  // Add nodes that only occur as an edge endpoint
  edges.forEach((e) => {
    [e.source, e.target].forEach((id) => {
      if (!nodes.has(id)) {
        nodes.set(id, { id, label: id, group: undefined, degree: 0, data: {} });
      }
    });
  });

  // Count degrees
  edges.forEach((e) => {
    const s = nodes.get(e.source);
    const t = nodes.get(e.target);
    if (s) s.degree += 1;
    if (t) t.degree += 1;
  });

  return capNodes(Array.from(nodes.values()), Array.from(edges.values()), seenEdges, maxNodes);
};

/**
 * Limit to the most important nodes (highest degree first) and keep only edges
 * whose both endpoints remain. If it truncates, the result says so.
 */
export const capNodes = (
  nodes: GraphNode[],
  edges: GraphEdge[],
  totalEdges: number,
  maxNodes?: number
): GraphData => {
  if (!maxNodes || maxNodes <= 0 || nodes.length <= maxNodes) {
    return { nodes, edges, totalEdges, truncated: false };
  }
  const kept = [...nodes].sort((a, b) => b.degree - a.degree).slice(0, maxNodes);
  const keptIds = new Set(kept.map((n) => n.id));
  const keptEdges = edges.filter((e) => keptIds.has(e.source) && keptIds.has(e.target));
  return { nodes: kept, edges: keptEdges, totalEdges, truncated: true };
};

/**
 * The caption a node is drawn with: its label - unless that only repeats its type ("E-mail" under an e-mail icon) and
 * the node has a title of its own (sourceTitleField / targetTitleField), which then says which one it is.
 */
export const nodeCaption = (node: Pick<GraphNode, 'label' | 'group' | 'attrs'>): string => {
  const title = node.attrs?.title;
  const bare = !node.label || (!!node.group && node.label.trim().toLowerCase() === node.group.trim().toLowerCase());
  return title && bare ? title : node.label;
};

/** Groups in a stable order - the basis for fixed colour slots. */
export const graphGroups = (nodes: GraphNode[]): string[] => {
  const set = new Set<string>();
  nodes.forEach((n) => { if (n.group) set.add(n.group); });
  return Array.from(set).sort((a, b) => a.localeCompare(b, uiLocale()));
};

/** Node size from the degree: between min and max, square-root scaling. */
export const nodeSize = (degree: number, maxDegree: number, min = 18, max = 46): number => {
  if (maxDegree <= 0) return min;
  const t = Math.sqrt(Math.max(0, degree) / maxDegree);
  return Math.round(min + t * (max - min));
};

/**
 * At most `maxEdges` edges, the heaviest first (viewer setting "max edges"). Nodes that only hung on
 * dropped edges go with them; nodes that never had an edge stay.
 */
export const limitEdges = (graph: GraphData, maxEdges?: number): GraphData => {
  if (!maxEdges || maxEdges <= 0 || graph.edges.length <= maxEdges) return graph;
  const kept = graph.edges
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (b.e.weight ?? 1) - (a.e.weight ?? 1) || a.i - b.i)
    .slice(0, maxEdges)
    .sort((a, b) => a.i - b.i)
    .map(x => x.e);
  const hadEdge = new Set<string>();
  graph.edges.forEach(e => { hadEdge.add(e.source); hadEdge.add(e.target); });
  const touched = new Set<string>();
  kept.forEach(e => { touched.add(e.source); touched.add(e.target); });
  return { ...graph, edges: kept, nodes: graph.nodes.filter(n => touched.has(n.id) || !hadEdge.has(n.id)) };
};

export interface MergeResult { graph: GraphData; addedNodes: string[]; addedEdges: string[]; skippedNodes: number }

/**
 * Adds an expansion (the neighbourhood of a double-clicked node) to a graph. Known nodes and edges stay as
 * they are; new ones are added until the graph holds `maxNodes` nodes - the rest is counted, not drawn.
 */
export const mergeGraphs = (base: GraphData, extra: GraphData, maxNodes: number): MergeResult => {
  const nodes = new Map(base.nodes.map(n => [n.id, n] as const));
  const addedNodes: string[] = [];
  let skippedNodes = 0;
  extra.nodes.forEach(n => {
    if (nodes.has(n.id)) return;
    if (nodes.size >= maxNodes) { skippedNodes += 1; return; }
    nodes.set(n.id, { ...n, degree: 0 });
    addedNodes.push(n.id);
  });
  const evidenceKey = (e: GraphEdge) => JSON.stringify([e.source, e.target, e.label ?? '', e.data ?? {}]);
  const edgeIds = new Set(base.edges.map(e => e.id));
  const evidence = new Set(base.edges.map(evidenceKey));
  const edges = [...base.edges];
  const addedEdges: string[] = [];
  extra.edges.forEach((e, i) => {
    if (!nodes.has(e.source) || !nodes.has(e.target)) return;
    const isEvidence = /^edge:\[.*,\d+\]$/.test(e.id);
    if (isEvidence ? evidence.has(evidenceKey(e)) : edgeIds.has(e.id)) return;
    const id = edgeIds.has(e.id) ? `${e.id}#x${i}` : e.id;
    edgeIds.add(id);
    evidence.add(evidenceKey(e));
    edges.push({ ...e, id });
    addedEdges.push(id);
  });
  const degree = new Map<string, number>();
  edges.forEach(e => {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  });
  const merged = Array.from(nodes.values()).map(n => {
    const d = degree.get(n.id) ?? 0;
    return d === n.degree ? n : { ...n, degree: d };
  });
  return {
    graph: { nodes: merged, edges, totalEdges: base.totalEdges + addedEdges.length, truncated: base.truncated || skippedNodes > 0 },
    addedNodes, addedEdges, skippedNodes
  };
};
