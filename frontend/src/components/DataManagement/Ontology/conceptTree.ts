import type { Concept, OntologyModel, Taxonomy } from './ontologyTypes';

/** Concepts in tree order (each followed by its narrower concepts) with their depth. */
export const conceptRows = (concepts: Concept[]): { concept: Concept; depth: number }[] => {
  const codes = new Set(concepts.map(c => c.code));
  const children = new Map<string, Concept[]>();
  concepts.forEach(c => {
    const parent = c.parent && codes.has(c.parent) ? c.parent : '';
    children.set(parent, [...(children.get(parent) || []), c]);
  });
  const out: { concept: Concept; depth: number }[] = [];
  const seen = new Set<string>();
  const walk = (parent: string, depth: number) => {
    for (const c of children.get(parent) || []) {
      if (seen.has(c.code)) continue;
      seen.add(c.code);
      out.push({ concept: c, depth });
      walk(c.code, depth + 1);
    }
  };
  walk('', 0);
  concepts.filter(c => !seen.has(c.code)).forEach(c => out.push({ concept: c, depth: 0 }));
  return out;
};

/** The properties of the model bound to a taxonomy, as "type · column". */
export const boundProperties = (model: OntologyModel, taxonomy: string) =>
  model.objectTypes.flatMap(t => t.properties.filter(p => p.taxonomy === taxonomy).map(p => ({ type: t, property: p })));

export const withTaxonomy = (model: OntologyModel, index: number, next: Taxonomy): OntologyModel => ({
  ...model,
  taxonomies: model.taxonomies.map((x, i) => (i === index ? next : x))
});

/** Adds a value to a concept's synonyms (once). */
export const withSynonym = (taxonomy: Taxonomy, code: string, value: string): Taxonomy => ({
  ...taxonomy,
  concepts: taxonomy.concepts.map(c => (c.code === code && !c.altLabels.includes(value) ? { ...c, altLabels: [...c.altLabels, value] } : c))
});

/** A code not used yet, from a label. */
export const freeCode = (taxonomy: Taxonomy, label: string): string => {
  const base = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'concept';
  let code = base;
  for (let n = 2; taxonomy.concepts.some(c => c.code === code); n++) code = `${base}-${n}`;
  return code;
};
