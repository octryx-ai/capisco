import type { PageQueryDef } from '../../../store/slices/pageQuerySlice';
import type { QueryUsage } from '../model/usage';
import type { TFunc } from '../../../../utils/translateFunction';

/**
 * The page's query overview in words: what each query delivers, its kind, who uses it and how it is doing.
 * A query's own `description` wins; otherwise it is described from its chart measures or last answer's columns.
 */


export type QueryKindLabel = 'fields' | 'sql' | 'provider' | 'derived' | 'graph';

export const kindOf = (q: PageQueryDef): QueryKindLabel =>
  q.derive?.from ? 'derived' : q.kind === 'chart' ? 'fields' : q.kind === 'provider' ? 'provider' : q.kind === 'cypher' ? 'graph' : 'sql';

export const kindText = (t: TFunc, kind: QueryKindLabel): string => {
  switch (kind) {
    case 'fields':
      return t('widgetEditor.overview.kindFields', { defaultValue: 'Fields' });
    case 'provider':
      return t('widgetEditor.overview.kindProvider', { defaultValue: 'Provider' });
    case 'derived':
      return t('widgetEditor.overview.kindDerived', { defaultValue: 'View' });
    case 'graph':
      return t('widgetEditor.overview.kindGraph', { defaultValue: 'Graph' });
    default:
      return 'SQL';
  }
};

const shortList = (items: string[], max = 4): string => (items.length <= max ? items.join(', ') : `${items.slice(0, max).join(', ')} +${items.length - max}`);

export const describeQuery = (t: TFunc, q: PageQueryDef, rows?: unknown): string => {
  if (q.description?.trim()) return q.description.trim();
  const kind = kindOf(q);
  if (kind === 'fields' && q.chart?.metrics?.length) {
    const measures = q.chart.metrics.map(
      m => m.label || m.metric || (m.column ? `${m.column} (${m.aggregate || 'sum'})` : t('widgetEditor.metric.count', { defaultValue: 'Count' }))
    );
    const by = [q.chart.x?.column, ...(q.chart.groupBy || [])].filter((x): x is string => !!x);
    return by.length
      ? t('widgetEditor.overview.measuresBy', { defaultValue: '{{measures}} by {{by}}', measures: shortList(measures, 3), by: by.join(', ') })
      : shortList(measures, 3);
  }
  if (kind === 'derived') return t('widgetEditor.overview.viewOf', { defaultValue: 'View of {{name}}', name: q.derive!.from });
  if (kind === 'provider') return t('widgetEditor.overview.providerN', { defaultValue: 'Server data: {{id}}', id: String(q.providerId || '—') });
  const first = Array.isArray(rows) && rows[0] && typeof rows[0] === 'object' ? Object.keys(rows[0] as object) : [];
  if (first.length) return t('widgetEditor.overview.columns', { defaultValue: 'Columns {{columns}}', columns: shortList(first) });
  return kind === 'graph'
    ? t('widgetEditor.overview.graph', { defaultValue: 'Graph query' })
    : t('widgetEditor.overview.ownSql', { defaultValue: 'Hand-written query' });
};

/** "Volume by category, 9 tiles, 2 bindings" */
export const usageText = (t: TFunc, usage: QueryUsage): string => {
  const parts: string[] = [];
  const named = usage.readers.filter(r => r.title).map(r => r.title);
  const unnamed = usage.readers.length - named.length;
  if (named.length) parts.push(shortList(named, 2));
  if (unnamed > 0) parts.push(t('widgetEditor.overview.tiles', { defaultValue: '{{count}} tiles', count: unnamed }));
  if (usage.bindings.length) parts.push(t('widgetEditor.overview.bindings', { defaultValue: '{{count}} bindings', count: usage.bindings.length }));
  if (usage.queries.length) parts.push(t('widgetEditor.overview.baseOf', { defaultValue: 'base of {{names}}', names: usage.queries.join(', ') }));
  return parts.join(', ') || t('widgetEditor.overview.unused', { defaultValue: 'not used yet' });
};
