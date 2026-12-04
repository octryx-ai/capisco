import type { PageQueryDef, QueryTrigger } from './pageQueryDef';

/**
 * Which triggers are in the SQL: ${filter.x} -> filters, ${param.x} / ${input.x} -> params, a row field -> selection.
 * ${t:key} and ${user.*} add no trigger; counting them as 'selection' made one row click rerun every translated query.
 */
export const deriveTriggers = (sql: string): QueryTrigger[] => {
  const triggers = new Set<QueryTrigger>();
  const matches = String(sql || '').matchAll(/\$\{([^}]+)\}/g);
  for (const m of matches) {
    const name = String(m[1]).trim();
    if (name.startsWith('filter.')) triggers.add('filters');
    else if (name.startsWith('param.')) triggers.add('params');
    else if (name.startsWith('input.')) triggers.add('params');
    else if (name.startsWith('t:') || name.startsWith('user.')) continue;
    else triggers.add('selection');
  }
  return Array.from(triggers);
};

/** The placeholder-bearing text of a query: its SQL, or the string values of its provider params. */
export const templateOf = (def: Pick<PageQueryDef, 'sql'> & Partial<Pick<PageQueryDef, 'kind' | 'params'>>): string =>
  def.kind === 'provider' || def.kind === 'chart'
    ? Object.values(def.params || {}).filter((value): value is string => typeof value === 'string').join('\n')
    : String(def.sql || '');

/**
 * A query's triggers, determined while READING: without an explicit setting they are derived from the SQL.
 * Storing the derived value would freeze it and stop fitting as soon as someone changes the SQL.
 */
export const triggersOf = (def: Pick<PageQueryDef, 'dependsOn' | 'sql'> & Partial<Pick<PageQueryDef, 'kind' | 'params' | 'chart'>>): QueryTrigger[] => {
  if (def.dependsOn && def.dependsOn.length) return def.dependsOn;
  const derived = deriveTriggers(templateOf(def));
  // a chart description that takes the page's cross-filters reruns when they change (they are page filter values)
  return def.kind === 'chart' && def.chart?.crossFilter === true && !derived.includes('filters') ? [...derived, 'filters'] : derived;
};
