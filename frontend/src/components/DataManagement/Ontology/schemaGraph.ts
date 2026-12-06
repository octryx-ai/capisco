import type { GraphEdgeSpec, GraphNodeSpec } from '../../Objects/graph/objectGraphElements';
import type { OntologyModel } from './ontologyTypes';

/** The root of a type's is-a chain, so a family of types shares one colour. */
export const familyOf = (model: OntologyModel, key: string): string => {
  const parents = new Map(model.specializations.filter(s => s.status !== 'REJECTED').map(s => [s.subType, s.superType] as const));
  const seen = new Set<string>();
  let current = key;
  while (parents.has(current) && !seen.has(current)) {
    seen.add(current);
    current = parents.get(current) as string;
  }
  return current;
};

/** Types as cards, relations as named edges and is-a links as dashed edges; rejected elements are left out. */
export const schemaGraph = (model: OntologyModel, subLine: (abstract: boolean, table?: string | null) => string) => {
  const nodes: GraphNodeSpec[] = model.objectTypes.filter(t => t.status !== 'REJECTED').map(t => ({
    id: t.key,
    name: t.name,
    sub: subLine(Boolean(t.abstractType), t.table),
    icon: t.icon,
    group: familyOf(model, t.key),
    faded: t.status === 'SUGGESTED'
  }));
  const edges: GraphEdgeSpec[] = [
    ...model.relations.filter(r => r.status !== 'REJECTED').map(r => ({
      id: `r:${r.key}`, source: r.sourceType, target: r.targetType, label: r.forwardName, kind: 'relation' as const, faded: r.status === 'SUGGESTED'
    })),
    ...model.specializations.filter(s => s.status !== 'REJECTED').map(s => ({
      id: `s:${s.key || `${s.subType}>${s.superType}`}`, source: s.subType, target: s.superType, kind: 'isa' as const, faded: s.status === 'SUGGESTED'
    }))
  ];
  return { nodes, edges };
};
