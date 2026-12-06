import type { FacetNode, TypeInfo } from './objectTypes';

/** Nodes in tree order with their depth; nodes whose parent is not in the list are roots. */
export const facetRows = (nodes: FacetNode[]): { node: FacetNode; depth: number }[] => {
  const codes = new Set(nodes.map(n => n.code));
  const children = new Map<string, FacetNode[]>();
  nodes.forEach(n => {
    const parent = n.parent && codes.has(n.parent) ? n.parent : '';
    children.set(parent, [...(children.get(parent) || []), n]);
  });
  const out: { node: FacetNode; depth: number }[] = [];
  const seen = new Set<string>();
  const walk = (parent: string, depth: number) => {
    for (const n of children.get(parent) || []) {
      if (seen.has(n.code)) continue;
      seen.add(n.code);
      out.push({ node: n, depth });
      walk(n.code, depth + 1);
    }
  };
  walk('', 0);
  return out;
};

/** Types in is-a order (super types before their subtypes) with their depth. */
export const typeRows = (types: TypeInfo[]): { type: TypeInfo; depth: number }[] => {
  const keys = new Set(types.map(t => t.key));
  const children = new Map<string, TypeInfo[]>();
  types.forEach(t => {
    const parent = t.parent && keys.has(t.parent) ? t.parent : '';
    children.set(parent, [...(children.get(parent) || []), t]);
  });
  const out: { type: TypeInfo; depth: number }[] = [];
  const seen = new Set<string>();
  const walk = (parent: string, depth: number) => {
    for (const t of children.get(parent) || []) {
      if (seen.has(t.key)) continue;
      seen.add(t.key);
      out.push({ type: t, depth });
      walk(t.key, depth + 1);
    }
  };
  walk('', 0);
  return out;
};
