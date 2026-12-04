import type { PageQueryDef } from '../../../store/slices/pageQuerySlice';
import type { ContainerComponent } from '../../../types';
import { BUILDER_WIDGETS } from '../../chartbuilder/state';

/**
 * Where a tile's rows come from, as the widget editor sees it. The editor never invents a second query model: a
 * tile reads a page query by name (kind chart = built from fields, kind sql = hand-written), or - for older tiles -
 * its own SQL on the widget (component.dataset + properties.query).
 */
export type TileSource =
  /** no data yet: the editor starts with fields */
  | { kind: 'none' }
  /** a chart page query, built from fields */
  | { kind: 'fields'; query: PageQueryDef }
  /** a hand-written SQL page query */
  | { kind: 'sql'; query: PageQueryDef }
  /** the widget's own SQL (properties.query on component.dataset) */
  | { kind: 'own'; datasetId: string; sql: string }
  /** a data provider, a Cypher query or a derived query: shown, edited in the page's queries */
  | { kind: 'other'; query: PageQueryDef; what: 'provider' | 'cypher' | 'derived' }
  /** the widget names a page query the page does not have (yet) */
  | { kind: 'missing'; name: string };

/** The tile types this round gives the editor: charts, number tiles, tables - every widget the chart builder serves. */
export const offersWidgetEditor = (type: string): boolean => type in BUILDER_WIDGETS;

export const tileSource = (component: ContainerComponent, queries: Record<string, PageQueryDef>): TileSource => {
  const props = component.properties || {};
  const name = String(props.queryName || '').trim();
  if (name) {
    const query = queries[name];
    if (!query) return { kind: 'missing', name };
    if (query.derive?.from) return { kind: 'other', query, what: 'derived' };
    if (query.kind === 'chart') return { kind: 'fields', query };
    if (query.kind === 'provider') return { kind: 'other', query, what: 'provider' };
    if (query.kind === 'cypher') return { kind: 'other', query, what: 'cypher' };
    return { kind: 'sql', query };
  }
  const sql = String(props.query || '').trim();
  if (sql) return { kind: 'own', datasetId: String(component.dataset || ''), sql };
  return { kind: 'none' };
};

/** Placeholders a statement reads, in order of appearance: ${filter.tenant} -> filter.tenant. */
export const placeholdersOf = (sql: string): string[] =>
  [...new Set([...String(sql || '').matchAll(/\$\{([^}]+)\}/g)].map(m => m[1].trim()))];

/** The page filters among a statement's placeholders (filter.tenant -> tenant; cross-filters cf.x stay cf.x). */
export const filterNamesOf = (sql: string): string[] =>
  placeholdersOf(sql).filter(p => p.startsWith('filter.')).map(p => p.slice('filter.'.length));
