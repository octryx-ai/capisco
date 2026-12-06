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

/** Adds the related objects of one step (no duplicates) and an edge from the expanded node to each. */
export const expand = (graph: ExplorerGraph, from: string, related: RelatedObjects, limit: number): ExplorerGraph => {
  const known = new Set(graph.nodes.map(n => n.id));
  const nodes = [...graph.nodes];
  const edges = [...graph.edges];
  related.items.slice(0, limit).forEach((item: ObjectRef) => {
    const id = nodeId(item.type, item.id);
    if (!known.has(id)) {
      known.add(id);
      nodes.push({ id, type: { ...related.type, key: item.type }, objectId: item.id, title: item.title || item.id, properties: item.properties || [] });
    }
    const [source, target] = related.direction === 'forward' ? [from, id] : [id, from];
    const edgeId = `${related.relation}|${source}|${target}`;
    if (!edges.some(e => e.id === edgeId)) edges.push({ id: edgeId, source, target, label: related.name, kind: 'relation' });
  });
  return { nodes, edges };
};
