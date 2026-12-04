/**
 * Page cross-filtering rules, pure: a cross-filter is an ordinary page filter value `cf.<field>` (SQL reads
 * `${filter.cf.customer}`, a time bucket also gives `.from`/`.to`), and chart queries with `crossFilter: true` are
 * narrowed by the server. Opt-in via page setting `crossFilter: 'on'` and per widget
 * crossFilterEmit/Receive/Ignore/Map; the source widget is never filtered by its own filter.
 */

export const CF_PREFIX = 'cf.';
import { uiDateLocale } from '../../utils/intlLocale';
/** A field name that can be a cross-filter key (the server takes exactly these, ChartPlanner.CROSS_FILTER_KEY). */
export const CF_FIELD = /^[A-Za-z_][A-Za-z0-9_]{0,99}$/;
export const MAX_CROSS_FILTERS = 20;
const MAX_VALUE = 200;

export type CfValue = string | number | boolean;

export interface CrossFilter {
  field: string;
  /** what the queries get; a time bucket is `between <from> and <to>` */
  value: CfValue;
  /** the widget that set it (never filtered by it), null when unknown */
  sourceId: string | null;
  /** the page query that widget shows */
  sourceQuery: string | null;
  /** a time bucket: its local bounds (yyyy-MM-ddTHH:mm:ss) */
  range?: { from: string; to: string } | null;
}

const text = (v: unknown): string => (v === undefined || v === null ? '' : String(v).trim());
const list = (v: unknown): string[] =>
  text(v)
    .split(',')
    .map(s => s.trim())
    .filter(s => CF_FIELD.test(s));

export const cfKey = (field: string): string => CF_PREFIX + field;
export const isCfKey = (key: string): boolean => key.startsWith(CF_PREFIX);

const scalar = (v: unknown): v is CfValue =>
  (typeof v === 'string' && v.trim() !== '' && v.length <= MAX_VALUE) || (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean';

export const sameValue = (a: unknown, b: unknown): boolean => text(a) === text(b);

// ------------------------------------------------------------------ time buckets

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/;
const pad = (n: number) => String(n).padStart(2, '0');
const local = (d: Date): string =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;

/** The bucket a time x stands for: [x, x + grain) as local texts; null when x is not a local date-time. */
export const bucketRange = (x: unknown, grain: string | undefined): { from: string; to: string } | null => {
  const m = LOCAL.exec(text(x));
  if (!m || !grain) return null;
  const start = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)));
  const end = new Date(start.getTime());
  switch (grain) {
    case 'minute':
      end.setUTCMinutes(end.getUTCMinutes() + 1);
      break;
    case '5m':
      end.setUTCMinutes(end.getUTCMinutes() + 5);
      break;
    case '15m':
      end.setUTCMinutes(end.getUTCMinutes() + 15);
      break;
    case 'hour':
      end.setUTCHours(end.getUTCHours() + 1);
      break;
    case 'day':
      end.setUTCDate(end.getUTCDate() + 1);
      break;
    case 'week':
      end.setUTCDate(end.getUTCDate() + 7);
      break;
    case 'month':
      end.setUTCMonth(end.getUTCMonth() + 1);
      break;
    case 'quarter':
      end.setUTCMonth(end.getUTCMonth() + 3);
      break;
    case 'year':
      end.setUTCFullYear(end.getUTCFullYear() + 1);
      break;
    default:
      return null;
  }
  return { from: local(start), to: local(end) };
};

const BETWEEN = /^between\s+(\S+)\s+and\s+(\S+)$/i;
export const rangeValue = (r: { from: string; to: string }): string => `between ${r.from} and ${r.to}`;
export const parseRange = (v: unknown): { from: string; to: string } | null => {
  const m = BETWEEN.exec(text(v));
  return m ? { from: m[1], to: m[2] } : null;
};

/** A readable text for a bucket: a day, a month, a quarter, a year, or from-to. */
export const describeRange = (r: { from: string; to: string }, locale = uiDateLocale()): string => {
  const a = LOCAL.exec(r.from);
  const b = LOCAL.exec(r.to);
  if (!a || !b) return `${r.from} – ${r.to}`;
  const s = new Date(Date.UTC(+a[1], +a[2] - 1, +a[3], +(a[4] || 0), +(a[5] || 0)));
  const e = new Date(Date.UTC(+b[1], +b[2] - 1, +b[3], +(b[4] || 0), +(b[5] || 0)));
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => {
    try {
      return d.toLocaleString(locale, { timeZone: 'UTC', ...o });
    } catch {
      return local(d);
    }
  };
  const midnight = s.getUTCHours() === 0 && s.getUTCMinutes() === 0;
  const days = (e.getTime() - s.getTime()) / 86_400_000;
  const months = (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + e.getUTCMonth() - s.getUTCMonth();
  if (midnight && s.getUTCDate() === 1 && e.getUTCDate() === 1 && months === 12 && s.getUTCMonth() === 0) return String(s.getUTCFullYear());
  if (midnight && s.getUTCDate() === 1 && e.getUTCDate() === 1 && months === 3) return `Q${Math.floor(s.getUTCMonth() / 3) + 1} ${s.getUTCFullYear()}`;
  if (midnight && s.getUTCDate() === 1 && e.getUTCDate() === 1 && months === 1) return fmt(s, { month: 'long', year: 'numeric' });
  if (midnight && days === 1) return fmt(s, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const date = { day: '2-digit', month: '2-digit', year: 'numeric' } as const;
  if (midnight && days === 7) return `${fmt(s, date)} – ${fmt(new Date(e.getTime() - 86_400_000), date)}`;
  const time = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;
  if (days < 1 && s.getUTCDate() === e.getUTCDate()) return `${fmt(s, { ...date, ...time })}–${fmt(e, time)}`;
  return `${fmt(s, { ...date, ...time })} – ${fmt(e, { ...date, ...time })}`;
};

// ------------------------------------------------------------------ widget settings

export interface EmitSettings {
  mode: 'auto' | 'fields' | 'off';
  fields: string[];
}

export const emitSettings = (props: Record<string, unknown> = {}): EmitSettings => {
  const mode = text(props.crossFilterEmit);
  if (mode === 'off') return { mode: 'off', fields: [] };
  const fields = list(props.crossFilterFields);
  if (mode === 'fields') return { mode: fields.length ? 'fields' : 'off', fields };
  return { mode: 'auto', fields: [] };
};

export interface ReceiveSettings {
  off: boolean;
  ignore: string[];
  /** page field -> own field */
  map: Record<string, string>;
}

/** `customer_name=customer, land=country` (or a JSON object) -> { customer_name: 'customer', land: 'country' } */
export const parseFieldMap = (raw: unknown): Record<string, string> => {
  const out: Record<string, string> = {};
  const t = text(raw);
  if (!t) return out;
  if (t.startsWith('{')) {
    try {
      const o = JSON.parse(t);
      if (o && typeof o === 'object')
        Object.entries(o).forEach(([k, v]) => {
          if (CF_FIELD.test(k) && CF_FIELD.test(text(v))) out[k] = text(v);
        });
    } catch {
      /* unreadable: no mapping */
    }
    return out;
  }
  for (const part of t.split(/[,;\n]/)) {
    const [k, v] = part.split(/=|->|:/).map(s => (s || '').trim());
    if (k && v && CF_FIELD.test(k) && CF_FIELD.test(v)) out[k] = v;
  }
  return out;
};

export const receiveSettings = (props: Record<string, unknown> = {}): ReceiveSettings => ({
  off: text(props.crossFilterReceive) === 'off',
  ignore: list(props.crossFilterIgnore),
  map: parseFieldMap(props.crossFilterMap)
});

/**
 * One query, possibly shown by several widgets: it receives unless every widget showing it says off; ignore lists
 * and mappings add up. No widget found = the defaults.
 */
export const mergeReceive = (all: ReceiveSettings[]): ReceiveSettings => {
  if (!all.length) return { off: false, ignore: [], map: {} };
  return {
    off: all.every(r => r.off),
    ignore: [...new Set(all.flatMap(r => (r.off ? [] : r.ignore)))],
    map: Object.assign({}, ...all.filter(r => !r.off).map(r => r.map))
  };
};

// ------------------------------------------------------------------ the page

/** Every widget of a layout (containers, nested children, tabs ...), depth-first. */
export const widgetsOf = (containers: unknown): Array<{ id: string; type: string; content?: string; properties: Record<string, any> }> => {
  const out: Array<{ id: string; type: string; content?: string; properties: Record<string, any> }> = [];
  const seen = new Set<unknown>();
  const visit = (node: unknown, depth: number): void => {
    if (!node || typeof node !== 'object' || seen.has(node) || depth > 14) return;
    seen.add(node);
    if (Array.isArray(node)) {
      node.forEach(child => visit(child, depth + 1));
      return;
    }
    const n = node as Record<string, any>;
    if (typeof n.id === 'string' && typeof n.type === 'string' && n.properties && typeof n.properties === 'object') {
      out.push({ id: n.id, type: n.type, content: typeof n.content === 'string' ? n.content : undefined, properties: n.properties });
    }
    for (const key of ['containers', 'components', 'children', 'tabs', 'sections', 'items']) visit(n[key], depth + 1);
  };
  visit(containers, 0);
  return out;
};

export interface QueryLike {
  name: string;
  kind?: string;
  sql?: string;
  params?: Record<string, unknown>;
  chart?: { x?: { column?: string; grain?: string }; groupBy?: string[]; seriesLimit?: { rest?: string; otherLabel?: string }; crossFilter?: boolean } | null;
}

/** Props of the x field of the widget families, in the order they are looked at (chart query: the description's x). */
const X_PROPS = ['xField', 'dateField', 'countryField', 'timeField', 'labelField', 'sourceField', 'levelFields'];

export const xFieldOf = (props: Record<string, unknown>, def?: QueryLike | null): string | null => {
  if (def?.kind === 'chart' && def.chart?.x?.column) return def.chart.x.column;
  // the map layers name their x themselves: the region code, the flow's origin, the latitude of a point / density cell
  const own = (key: string): string | null => {
    const v = text(props[key]);
    return v && CF_FIELD.test(v) ? v : null;
  };
  if (text(props.mapLevel) === 'regions' && own('regionField')) return own('regionField');
  if (text(props.mapLayer) === 'flows') {
    const coords = ['fromLatField', 'fromLonField', 'toLatField', 'toLonField'].every(k => !!text(props[k]));
    return coords ? own('fromLatField') : own('fromField');
  }
  if (text(props.mapLayer) !== 'shapes' && own('latField')) return own('latField');
  for (const key of X_PROPS) {
    const first = text(props[key]).split(',')[0]?.trim();
    if (first && CF_FIELD.test(first)) return first;
  }
  return null;
};

export interface PointLike {
  componentId: string;
  queryName: string | null;
  point: { x: unknown; groups: Record<string, unknown> };
  series?: { key: string } | null;
  row?: Record<string, unknown>;
}

/**
 * The cross-filters a click on a point sets: automatic = x (a time x as its bucket) and the groups of the clicked
 * mark; 'fields' = exactly those fields (from x, the groups or the plotted row). Never the Top-N rest ("Other"), the
 * client-side bundle or an empty value.
 */
export const pointFilters = (detail: PointLike, props: Record<string, unknown>, def?: QueryLike | null): CrossFilter[] => {
  const emit = emitSettings(props);
  if (emit.mode === 'off') return [];
  const spec = def?.kind === 'chart' ? def.chart : null;
  const other = spec?.seriesLimit && spec.seriesLimit.rest !== 'drop' ? spec.seriesLimit.otherLabel || 'Other' : null;
  const xField = xFieldOf(props, def);
  const grain = spec?.x?.grain;
  const found = new Map<string, { value: unknown; range?: { from: string; to: string } | null }>();
  const x = detail.point?.x;
  if (xField && x !== undefined && x !== null && x !== '' && !(other !== null && sameValue(x, other) && !grain)) {
    const range = grain ? bucketRange(x, grain) : null;
    if (!grain || range) found.set(xField, range ? { value: rangeValue(range), range } : { value: x });
  }
  if (detail.series?.key !== '__other__') {
    for (const [field, value] of Object.entries(detail.point?.groups || {})) {
      if (other !== null && sameValue(value, other)) continue;
      found.set(field, { value });
    }
  }
  const pick = emit.mode === 'fields' ? emit.fields.map(f => [f, found.get(f) ?? { value: detail.row?.[f] }] as const) : [...found.entries()];
  return pick
    .filter(([field, v]) => CF_FIELD.test(field) && scalar(v.value))
    .map(([field, v]) => ({ field, value: v.value as CfValue, range: v.range ?? null, sourceId: detail.componentId, sourceQuery: detail.queryName }));
};

/** A selected row (row-selected) of a widget that emits named fields. */
export const rowFilters = (row: Record<string, unknown> | null, props: Record<string, unknown>, componentId: string): CrossFilter[] | null => {
  const emit = emitSettings(props);
  if (emit.mode !== 'fields') return null;
  if (!row) return [];
  const queryName = text(props.queryName) || null;
  return emit.fields
    .filter(f => scalar(row[f]))
    .map(field => ({ field, value: row[field] as CfValue, range: null, sourceId: componentId, sourceQuery: queryName }));
};

/**
 * Click logic: all of the clicked values already set -> they go (toggle off); otherwise they are set, replacing other
 * values of the same fields. At most MAX_CROSS_FILTERS (the oldest go first).
 */
export const toggle = (current: CrossFilter[], incoming: CrossFilter[]): CrossFilter[] => {
  if (!incoming.length) return current;
  const active = incoming.every(i => current.some(c => c.field === i.field && sameValue(c.value, i.value)));
  const rest = current.filter(c => !incoming.some(i => i.field === c.field));
  return active ? rest : [...rest, ...incoming].slice(-MAX_CROSS_FILTERS);
};

/** The selection of one source widget replaced (a row selection: the widget owns these filters). */
export const replaceFromSource = (current: CrossFilter[], sourceId: string, incoming: CrossFilter[]): CrossFilter[] => {
  const rest = current.filter(c => c.sourceId !== sourceId && !incoming.some(i => i.field === c.field));
  return [...rest, ...incoming].slice(-MAX_CROSS_FILTERS);
};

/** The page filter values of the cross-filters: cf.<field>, and for a time bucket cf.<field>.from / .to. */
export const filterValues = (filters: CrossFilter[]): Record<string, CfValue> => {
  const out: Record<string, CfValue> = {};
  for (const f of filters) {
    out[cfKey(f.field)] = f.value;
    const r = f.range ?? parseRange(f.value);
    if (r) {
      out[`${cfKey(f.field)}.from`] = r.from;
      out[`${cfKey(f.field)}.to`] = r.to;
    }
  }
  return out;
};

/** The page filter values without the cross-filters (what a filter bar owns). */
export const withoutCrossFilters = <T>(filters: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(filters || {}).filter(([k]) => !isCfKey(k)));

/** Only the cross-filters of the page filter values (a filter bar keeps them when it writes its own). */
export const onlyCrossFilters = <T>(filters: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(filters || {}).filter(([k]) => isCfKey(k)));

// ------------------------------------------------------------------ URL

/** The URL query with the cross-filters: every cf.* parameter replaced by the current ones (?cf.customer=shop-alpha). */
export const searchWith = (search: string, filters: CrossFilter[]): string => {
  const params = new URLSearchParams(search);
  const keys: string[] = [];
  params.forEach((_v, k) => {
    if (isCfKey(k) && !keys.includes(k)) keys.push(k);
  });
  keys.forEach(k => params.delete(k));
  filters.forEach(f => params.set(cfKey(f.field), String(f.value)));
  const out = params.toString();
  return out ? `?${out}` : '';
};

/** The cross-filters a shared URL carries (without source - the host finds the widget that emits the field). */
export const fromSearch = (search: string): Array<{ field: string; value: string; range: { from: string; to: string } | null }> => {
  const out: Array<{ field: string; value: string; range: { from: string; to: string } | null }> = [];
  new URLSearchParams(search).forEach((value, key) => {
    if (!isCfKey(key)) return;
    const field = key.slice(CF_PREFIX.length);
    if (!CF_FIELD.test(field) || !scalar(value) || out.some(o => o.field === field)) return;
    out.push({ field, value, range: parseRange(value) });
  });
  return out.slice(0, MAX_CROSS_FILTERS);
};

/** The widget of the page that emits a field by default: a chart query with it on x or in groupBy, else an x prop. */
export const sourceFor = (
  field: string,
  widgets: ReturnType<typeof widgetsOf>,
  queries: Record<string, QueryLike>
): { sourceId: string; sourceQuery: string | null } | null => {
  for (const w of widgets) {
    const emit = emitSettings(w.properties);
    if (emit.mode === 'off') continue;
    const def = w.properties.queryName ? queries[w.properties.queryName] : undefined;
    const fields =
      emit.mode === 'fields'
        ? emit.fields
        : [xFieldOf(w.properties, def), ...(def?.kind === 'chart' ? def.chart?.groupBy || [] : [text(w.properties.seriesField)])].filter(Boolean);
    if (fields.includes(field)) return { sourceId: w.id, sourceQuery: text(w.properties.queryName) || null };
  }
  return null;
};

// ------------------------------------------------------------------ receiving

/** The cross-filter fields an SQL / provider / chart template reads as ${filter.cf.<field>} (or .from / .to). */
export const templateCrossFields = (template: string): string[] => {
  const out = new Set<string>();
  for (const m of String(template || '').matchAll(/\$\{\s*filter\.cf\.([A-Za-z_][A-Za-z0-9_]{0,99})(?:\.(?:from|to))?\s*\}/g)) out.add(m[1]);
  return [...out];
};

/**
 * What a chart query that takes cross-filters (`crossFilter: true`) sends: `cf.<own field>` for every cross-filter
 * that does not come from a widget of this query, is not ignored, mapped to the own field name where a mapping says
 * so. The server ignores fields its dataset does not have.
 */
export const chartCrossValues = (def: QueryLike, filters: CrossFilter[], receive: ReceiveSettings): Record<string, CfValue> => {
  const out: Record<string, CfValue> = {};
  if (def.kind !== 'chart' || def.chart?.crossFilter !== true || receive.off) return out;
  for (const f of filters) {
    if (f.sourceQuery && f.sourceQuery === def.name) continue;
    if (receive.ignore.includes(f.field)) continue;
    const own = receive.map[f.field] || f.field;
    out[cfKey(own)] = f.value;
  }
  return out;
};

/**
 * The cross-filters that narrow a query: for a chart query the ones it sends (and, once answered, the server applied);
 * for SQL the ones its text reads. The source widget's own query is never narrowed by its filter.
 */
export const filtersOnQuery = (
  def: QueryLike | undefined,
  filters: CrossFilter[],
  receive: ReceiveSettings,
  template: string,
  applied?: string[] | null
): CrossFilter[] => {
  if (!def || !filters.length) return [];
  if (def.kind === 'chart') {
    if (def.chart?.crossFilter !== true || receive.off) return [];
    return filters.filter(
      f =>
        !(f.sourceQuery && f.sourceQuery === def.name) && !receive.ignore.includes(f.field) && (!applied || applied.includes(receive.map[f.field] || f.field))
    );
  }
  const read = templateCrossFields(template);
  return filters.filter(f => read.includes(f.field) && !(f.sourceQuery && f.sourceQuery === def.name));
};

export type PointIntent = '' | 'drill' | 'select' | 'param' | 'crossfilter';

/**
 * The click of a widget: what it says, or - with nothing set and cross-filtering on for the page - cross-filter
 * (unless the widget emits nothing).
 */
export const pointIntent = (props: Record<string, unknown>, pageOn: boolean): PointIntent => {
  const v = text(props.pointClick);
  if (v === 'crossfilter') return pageOn ? v : '';
  if (v === 'drill' || v === 'select' || v === 'param') return v;
  return pageOn && emitSettings(props).mode !== 'off' ? 'crossfilter' : '';
};
