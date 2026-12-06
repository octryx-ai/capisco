import type { ObjectType, OntologyModel, Provenance, RelationType, SuggestionStatus } from './ontologyTypes';

/* Pure helpers of the review editor. */

export const emptyModel = (): OntologyModel => ({ objectTypes: [], relations: [], timeEvents: [], taxonomies: [], specializations: [] });

/** A model as the server sends it, with every list present. */
export const normalizeModel = (model: Partial<OntologyModel> | null | undefined): OntologyModel => ({
  objectTypes: model?.objectTypes || [],
  relations: model?.relations || [],
  timeEvents: model?.timeEvents || [],
  taxonomies: model?.taxonomies || [],
  specializations: model?.specializations || []
});

export interface StatusCounts {
  SUGGESTED: number;
  ACCEPTED: number;
  REJECTED: number;
}

export const countStatuses = (items: { status: SuggestionStatus }[]): StatusCounts =>
  items.reduce((counts, item) => ({ ...counts, [item.status]: counts[item.status] + 1 }), { SUGGESTED: 0, ACCEPTED: 0, REJECTED: 0 });

/** "92 %" for a score or rate between 0 and 1. */
export const percent = (value: number | null | undefined): string =>
  value === null || value === undefined ? '' : `${Math.round(value * 100)} %`;

/** The signals and decision of an element as one readable line. */
export const provenanceLine = (p: Provenance | null | undefined): string => {
  if (!p) return '';
  const parts = [p.signals.join(', ')];
  if (p.matchRate !== null && p.matchRate !== undefined) parts.push(`overlap ${percent(p.matchRate)}`);
  if (p.confirmedBy) parts.push(`${p.confirmedBy}${p.confirmedAt ? ` · ${p.confirmedAt.slice(0, 10)}` : ''}`);
  return parts.filter(Boolean).join(' · ');
};

export const typeName = (model: OntologyModel, key: string): string => model.objectTypes.find(t => t.key === key)?.name || key;

/** "Order → Customer" with the relation's forward name. */
export const relationLabel = (model: OntologyModel, r: RelationType): string =>
  `${typeName(model, r.sourceType)} → ${typeName(model, r.targetType)}`;

/** Replaces one object type in the model by key. */
export const withType = (model: OntologyModel, next: ObjectType): OntologyModel => ({
  ...model,
  objectTypes: model.objectTypes.map(t => (t.key === next.key ? next : t))
});

export const withRelation = (model: OntologyModel, key: string, patch: Partial<RelationType>): OntologyModel => ({
  ...model,
  relations: model.relations.map(r => (r.key === key ? { ...r, ...patch } : r))
});

/** Types a hand-made relation may connect: the accepted ones. */
export const acceptedTypes = (model: OntologyModel): ObjectType[] => model.objectTypes.filter(t => t.status === 'ACCEPTED');

/** Whether a relation shows a missing element of the source again (detection marks it). */
export const isMissing = (p: Provenance | null | undefined): boolean => Boolean(p?.signals.includes('missing-in-source'));

/** The type and its super types through is-a links not rejected, nearest first; a cycle stops the chain. */
export const typeChain = (model: OntologyModel, key: string): string[] => {
  const chain: string[] = [];
  for (let next: string | undefined = key; next && !chain.includes(next);) {
    chain.push(next);
    const current: string = next;
    next = model.specializations.find(s => s.subType === current && s.status !== 'REJECTED')?.superType;
  }
  return chain;
};

/** The types an element of this type may move to: its super types and every type below it. */
export const typeFamily = (model: OntologyModel, key: string): string[] => {
  const family = typeChain(model, key);
  const queue = [key];
  while (queue.length) {
    const parent = queue.shift();
    model.specializations.filter(s => s.superType === parent && s.status !== 'REJECTED' && !family.includes(s.subType))
      .forEach(s => { family.push(s.subType); queue.push(s.subType); });
  }
  return family;
};
