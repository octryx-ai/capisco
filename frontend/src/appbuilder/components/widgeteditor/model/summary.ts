import type { DatasetFields } from '../../../chartquery/types';
import type { BuilderState } from '../../chartbuilder/state';
import { typeInfo } from '../../chartbuilder/state';
import { aggregateLabels, grainLabels, rangeLabel } from '../../chartbuilder/texts';
import type { PageFilterOption } from '../../chartbuilder/pageFilters';
import type { Loading } from './loading';
import { loadWhenOf } from './loading';
import { resolveI18n } from '../../../utils/textResolve';
import type { TFunc } from '../../../../utils/translateFunction';

/**
 * The line on top of the editor: what the tile does, in one sentence a person reads without knowing SQL -
 * "Shows Number of tickets per day, split by Status · time range last 30 days · data from Tickets · loads when the page
 * opens · follows the filters Tenant, Month · 31 rows · 120 ms". Values are marked strong.
 */

export interface Segment {
  text: string;
  strong?: boolean;
}

export interface SummaryPart {
  segments: Segment[];
  tone?: 'ok' | 'error' | 'muted';
}


const OPEN = '\u0001';
const CLOSE = '\u0002';
/** A value inside a translated sentence; the markers become strong segments. */
export const strong = (value: string): string => `${OPEN}${value}${CLOSE}`;

export const segmentsOf = (text: string): Segment[] => {
  const out: Segment[] = [];
  const re = new RegExp(`${OPEN}([^${CLOSE}]*)${CLOSE}`, 'g');
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[1], strong: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
};

export const part = (text: string, tone?: SummaryPart['tone']): SummaryPart => ({ segments: segmentsOf(text), tone });

/** "a, b and c" in the reader's language. */
export const listText = (items: string[], lang = 'en'): string => {
  if (items.length <= 1) return items[0] || '';
  // Intl.ListFormat (ES2021) is in every supported browser; the project's lib setting predates it
  const ListFormat = (Intl as any).ListFormat;
  try {
    return ListFormat ? new ListFormat(lang, { type: 'conjunction' }).format(items) : items.join(', ');
  } catch {
    return items.join(', ');
  }
};

export interface SummaryContext {
  lang?: string;
  datasetName?: string;
  pageFilters: PageFilterOption[];
  loading: Loading;
  status?: { rows?: number; ms?: number; error?: string | null; loading?: boolean };
}

const filterLabel = (name: string, pageFilters: PageFilterOption[], t: TFunc): string => {
  const plain = name.startsWith('filter.') ? name.slice('filter.'.length) : name;
  // filter labels of generated pages are "t:<key>" texts
  return resolveI18n(pageFilters.find(f => f.name === plain)?.label, t) || plain;
};

/** "loads when the page opens · refreshes every 30 s" */
export const loadingParts = (t: TFunc, l: Loading, pageFilters: PageFilterOption[]): SummaryPart[] => {
  const when = loadWhenOf(l);
  const out: SummaryPart[] = [
    part(
      when === 'firstUse'
        ? t('widgetEditor.summary.loadsFirstUse', { defaultValue: 'loads when the tile is first shown' })
        : when === 'manual'
          ? t('widgetEditor.summary.loadsManual', { defaultValue: 'loads only when asked' })
          : t('widgetEditor.summary.loadsOnOpen', { defaultValue: 'loads when the page opens' })
    )
  ];
  if (l.refreshFrom) {
    out.push(
      part(t('widgetEditor.summary.liveFrom', { defaultValue: 'live update chosen in {{filter}}', filter: strong(filterLabel(l.refreshFrom, pageFilters, t)) }))
    );
  } else if (l.refreshIntervalMs) {
    out.push(
      part(t('widgetEditor.summary.refreshEvery', { defaultValue: 'refreshes every {{interval}}', interval: strong(intervalText(t, l.refreshIntervalMs)) }))
    );
  }
  return out;
};

export const intervalText = (t: TFunc, ms: number): string =>
  ms < 60000
    ? t('widgetEditor.interval.seconds', { defaultValue: '{{n}} s', n: Math.round(ms / 1000) })
    : t('widgetEditor.interval.minutes', { defaultValue: '{{n}} min', n: Math.round(ms / 60000) });

export const statusPart = (t: TFunc, status?: SummaryContext['status']): SummaryPart | null => {
  if (!status) return null;
  if (status.loading) return part(t('widgetEditor.summary.loading', { defaultValue: 'loading…' }), 'muted');
  if (status.error) return part(t('widgetEditor.summary.failed', { defaultValue: 'the query failed' }), 'error');
  if (status.rows === undefined) return null;
  const rows = t('widgetEditor.summary.rows', { defaultValue: '{{count}} rows', count: status.rows });
  return part(status.ms !== undefined ? `${rows} · ${status.ms} ms` : rows, 'ok');
};

const metricName = (t: TFunc, state: BuilderState, key: string, fields: DatasetFields | null): string => {
  const m = state.metrics.find(x => x.key === key);
  if (!m) return '';
  if (m.label?.trim()) return m.label.trim();
  if (m.metric) return fields?.metrics.find(x => x.name === m.metric)?.label || m.metric;
  if (!m.column) return t('chartBuilder.fields.rowCount', { defaultValue: 'Number of rows' });
  const field = fields?.fields.find(f => f.name === m.column)?.label || m.column;
  return `${field} · ${aggregateLabels(t)[m.aggregate || 'sum']}`;
};

const fieldName = (fields: DatasetFields | null, name: string): string => fields?.fields.find(f => f.name === name)?.label || name;

/** What the tile shows, values marked strong: "Cancellations per day, split by Zone" ('' while nothing is chosen). */
export const showsText = (t: TFunc, state: BuilderState, fields: DatasetFields | null, lang?: string): string => {
  const info = typeInfo(state.type);
  const metrics = state.metrics
    .slice(0, info.metricsMax)
    .map(m => metricName(t, state, m.key, fields))
    .filter(Boolean);
  if (!metrics.length) return '';
  let sentence = strong(listText(metrics, lang));
  if (info.x !== 'none' && state.x?.column) {
    sentence +=
      ' ' +
      (state.x.grain
        ? strong(grainLabels(t)[state.x.grain])
        : t('widgetEditor.summary.byField', { defaultValue: 'by {{field}}', field: strong(fieldName(fields, state.x.column)) }));
  }
  const groups = state.groupBy.filter(g => g !== state.x?.column).slice(0, info.groupsMax);
  if (groups.length) {
    sentence += t('widgetEditor.summary.splitBy', {
      defaultValue: ', split by {{fields}}',
      fields: strong(
        listText(
          groups.map(g => fieldName(fields, g)),
          lang
        )
      )
    });
  }
  if (state.topN && (groups.length || (state.x && !state.x.grain))) {
    sentence += t('widgetEditor.summary.topN', { defaultValue: ', top {{n}}', n: state.topN.count });
  }
  return sentence;
};

/** The same sentence as plain text - the query's description in the page's query overview. */
export const plainText = (marked: string): string => marked.split(OPEN).join('').split(CLOSE).join('');

/** The summary of a tile built from fields. */
export const fieldsSummary = (t: TFunc, state: BuilderState, fields: DatasetFields | null, ctx: SummaryContext): SummaryPart[] => {
  const out: SummaryPart[] = [];
  const shows = showsText(t, state, fields, ctx.lang);
  out.push(
    shows
      ? part(t('widgetEditor.summary.shows', { defaultValue: 'Shows {{what}}', what: shows }))
      : part(t('widgetEditor.summary.nothingYet', { defaultValue: 'Shows nothing yet - choose what to measure.' }), 'muted')
  );
  if (state.time?.bind) {
    out.push(
      part(
        t('widgetEditor.summary.timeFrom', {
          defaultValue: 'time range from the filter {{filter}}',
          filter: strong(filterLabel(state.time.bind, ctx.pageFilters, t))
        })
      )
    );
  } else if (state.time?.range) {
    out.push(part(t('widgetEditor.summary.timeRange', { defaultValue: 'time range {{range}}', range: strong(rangeLabel(t, state.time.range)) })));
  }
  if (ctx.datasetName) out.push(part(t('widgetEditor.summary.dataFrom', { defaultValue: 'data from {{dataset}}', dataset: strong(ctx.datasetName) })));
  out.push(...loadingParts(t, ctx.loading, ctx.pageFilters));
  const followed = [...new Set(state.filters.map(f => f.bind).filter((b): b is string => !!b))];
  if (followed.length) {
    out.push(
      part(
        t('widgetEditor.summary.follows', {
          defaultValue: 'follows the filters {{filters}}',
          filters: strong(followed.map(f => filterLabel(f, ctx.pageFilters, t)).join(', '))
        })
      )
    );
  }
  const status = statusPart(t, ctx.status);
  if (status) out.push(status);
  return out;
};

/** The summary of a tile on hand-written SQL: what it returns, what it depends on. */
export const sqlSummary = (t: TFunc, input: { columns: string[]; filters: string[]; description?: string }, ctx: SummaryContext): SummaryPart[] => {
  const out: SummaryPart[] = [];
  if (input.description?.trim()) {
    out.push(part(t('widgetEditor.summary.delivers', { defaultValue: 'Delivers {{what}}', what: strong(input.description.trim()) })));
  } else if (input.columns.length) {
    const shown = input.columns.slice(0, 5);
    const more = input.columns.length - shown.length;
    out.push(
      part(
        t('widgetEditor.summary.columns', {
          defaultValue: 'Delivers the columns {{columns}}',
          columns: strong(shown.join(', ') + (more > 0 ? ` +${more}` : ''))
        })
      )
    );
  } else {
    out.push(part(t('widgetEditor.summary.ownSql', { defaultValue: 'Reads its own SQL' })));
  }
  if (ctx.datasetName) out.push(part(t('widgetEditor.summary.dataset', { defaultValue: 'dataset {{dataset}}', dataset: strong(ctx.datasetName) })));
  if (input.filters.length) {
    out.push(
      part(
        t('widgetEditor.summary.dependsOn', {
          defaultValue: 'depends on {{filters}}',
          filters: strong(input.filters.map(f => filterLabel(f, ctx.pageFilters, t)).join(', '))
        })
      )
    );
  }
  out.push(...loadingParts(t, ctx.loading, ctx.pageFilters));
  const status = statusPart(t, ctx.status);
  if (status) out.push(status);
  return out;
};
