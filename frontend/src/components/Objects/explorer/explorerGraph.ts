import type { GraphEdgeSpec, GraphNodeSpec } from '../graph/objectGraphElements';
import type { ObjectRef, ObjectView, PropertyValue, RelatedObjects, TypeInfo } from '../objectTypes';

/** What the explorer knows about one drawn object. */
export interface ExplorerNode {
  id: string;
  type: TypeInfo;
  objectId: string;
  title: string;
  properties: PropertyValue[];
}

export interface ExplorerGraph {
  nodes: ExplorerNode[];
  edges: GraphEdgeSpec[];
}

export const nodeId = (type: string, id: string) => `${type}:${id}`;

const first = (properties: PropertyValue[], kind: PropertyValue['kind']) => {
  const found = properties.find(p => p.kind === kind && p.value !== null && p.value !== undefined && p.value !== '');
  return found ? String(found.value) : null;
};

/** Cards for the canvas: title, type name, the object's first status and country. */
export const cards = (graph: ExplorerGraph): GraphNodeSpec[] =>
  graph.nodes.map(n => ({ id: n.id, name: n.title, sub: n.type.name, icon: n.type.icon, group: n.type.key,
    status: first(n.properties, 'STATUS'), country: first(n.properties, 'COUNTRY') }));

export const fromView = (view: ObjectView): ExplorerNode => ({
  id: nodeId(view.type.key, view.id), type: view.type, objectId: view.id, title: view.title || view.id, properties: view.properties
});

/**
 * Adds the related objects of one step (no duplicates) and an edge from the expanded node to each. Each object shows
 * as its own type from `types`, which matters when the relation ends at an abstract type.
 */
export const expand = (graph: ExplorerGraph, from: string, related: RelatedObjects, limit: number,
  types: Record<string, TypeInfo> = {}): ExplorerGraph => {
  const known = new Set(graph.nodes.map(n => n.id));
  const nodes = [...graph.nodes];
  const edges = [...graph.edges];
  related.items.slice(0, limit).forEach((item: ObjectRef) => {
    const id = nodeId(item.type, item.id);
    if (!known.has(id)) {
      known.add(id);
      nodes.push({ id, type: types[item.type] || { ...related.type, key: item.type }, objectId: item.id, title: item.title || item.id, properties: item.properties || [] });
    }
    const [source, target] = related.direction === 'forward' ? [from, id] : [id, from];
    const edgeId = `${related.relation}|${source}|${target}`;
    if (!edges.some(e => e.id === edgeId)) edges.push({ id: edgeId, source, target, label: related.name, kind: 'relation' });
  });
  return { nodes, edges };
};

/** The most cards the explorer draws; "Expand all" and a replayed layout stop there. */
export const MAX_NODES = 150;

/** How many related objects a step may still add: the step limit, or fewer near {@link MAX_NODES}. */
export const room = (graph: ExplorerGraph, limit: number) => Math.max(0, Math.min(limit, MAX_NODES - graph.nodes.length));

/** The type key and object id of a node id; ids may contain colons, type keys do not. */
export const parseNodeId = (id: string): { type: string; objectId: string } => {
  const cut = id.indexOf(':');
  return cut < 0 ? { type: id, objectId: '' } : { type: id.slice(0, cut), objectId: id.slice(cut + 1) };
};
