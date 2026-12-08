import { liveIntervalOf } from '../store/slices/pageQuerySlice';
import { dateText, instantOf, isoUtc, parseWall, startOfDay, startOfMonth, startOfWeek, wallOf, wallText } from './zone';
import { browserTimeZone } from '../../utils/timeZones';

/**
 * "Time range & filters" as a page property (layout.settings.pageFilters), rendered as a strip at the top that writes
 * the same window.appBuilderPageFilters values a filter bar does, so queries keep reading ${filter.x} under the
 * server's tenant scope. A time range N publishes N (chart grammar by default, or 'short' tokens like "24h"), N.spec
 * (always grammar) and N.from / N.to (UTC instants for SQL).
 */

/** A select / text filter of the header - the same shape as an entry of a filter bar's `filters`. */
export interface HeaderFilter {
  /** key: ${filter.<name>} */
  name: string;
  label?: string;
  /** select (default when options are given) | text | number | date */
  type?: string;
  placeholder?: string;
  options?: Array<string | { value: string; label?: string }>;
  /** 'tenants' = the tenants the signed-in user may see */
  optionsSource?: string;
  /** options from a page query: its rows, valueField / labelField (default: first / second column) */
  optionsQuery?: string;
  valueField?: string;
  labelField?: string;
  /** literal, or "${tenant.own}" */
  defaultValue?: string;
  /** a URL parameter that prefills the filter (links from other pages, kept from the filter bar) */
  urlParam?: string;
  allowAll?: boolean;
  required?: boolean;
}

export interface HeaderTime {
  /** the filter name the range is published under (default "range") */
  name: string;
  label?: string;
  /** a range token (see RANGE TOKENS) */
  defaultValue?: string;
  /** the quick ranges offered, in order */
  ranges?: string[];
  /** false: no custom from-to (default true) */
  custom?: boolean;
  format?: 'spec' | 'short';
  /** IANA zone of the calendar ranges and of custom wall times (default: the browser's time zone) */
  timeZone?: string;
}

export interface HeaderLive {
  name: string;
  label?: string;
  defaultValue?: string;
  options?: string[];
}

export interface PageFiltersDef {
  time?: HeaderTime | null;
  live?: HeaderLive | null;
  filters?: HeaderFilter[];
  /** true: changes wait for an "Apply" button (default: selects apply at once, text on Enter) */
  applyButton?: boolean;
  applyLabel?: string;
}

/** The viewer's choice: the time token, the live interval, the filter values. */
export interface HeaderState {
  time?: string;
  live?: string;
  values: Record<string, string>;
}

export const SETTINGS_KEY = 'pageFilters';
export const DEFAULT_ZONE = browserTimeZone();
export const DEFAULT_RANGES = ['15m', '1h', '6h', '24h', '7d', '30d', 'thisMonth', 'prevMonth'];
export const DEFAULT_LIVE = ['off', '15s', '30s', '1m', '5m'];

const NAME = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/;

const parseObject = (raw: unknown): any => {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch { return null; }
  }
  return typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
};

/** The stored definition as written (the settings card edits this, so half-typed rows survive), or null. */
export const storedPageFilters = (settings: Record<string, unknown> | null | undefined): Record<string, any> | null =>
  parseObject(settings?.[SETTINGS_KEY]);

/** The page's definition, or null when the page has none (older pages). Tolerant of AI-written JSON. */
export const parsePageFilters = (settings: Record<string, unknown> | null | undefined): PageFiltersDef | null => {
  const raw = storedPageFilters(settings);
  if (!raw) return null;
  const out: PageFiltersDef = {};
  const time = raw.time && typeof raw.time === 'object' ? raw.time : null;
  if (time) {
    const name = typeof time.name === 'string' && NAME.test(time.name.trim()) ? time.name.trim() : 'range';
    out.time = { ...time, name };
  }
  const live = raw.live && typeof raw.live === 'object' ? raw.live : null;
  if (live) {
    const name = typeof live.name === 'string' && NAME.test(live.name.trim()) ? live.name.trim() : 'live';
    out.live = { ...live, name };
  }
  const list = Array.isArray(raw.filters) ? raw.filters : typeof raw.filters === 'string' ? parseObjectList(raw.filters) : [];
  out.filters = list.filter((f: any) => f && typeof f.name === 'string' && NAME.test(f.name.trim()))
    .map((f: any) => ({ ...f, name: f.name.trim() }));
  if (raw.applyButton === true) out.applyButton = true;
  if (typeof raw.applyLabel === 'string' && raw.applyLabel.trim()) out.applyLabel = raw.applyLabel;
  if (!out.time && !out.live && !out.filters.length) return null;
  return out;
};

const parseObjectList = (text: string): any[] => {
  try { const v = JSON.parse(text); return Array.isArray(v) ? v : []; } catch { return []; }
};

// ------------------------------------------------------------------------------------------------------------- time

/**
 * RANGE TOKENS: "<n>m" / "<n>h" / "<n>d" (last n minutes / hours / days), today, yesterday, thisWeek, thisMonth,
 * prevMonth; a custom range is "<from>..<to>" in wall time of the zone ("2026-10-01T00:00..2026-11-01T00:00").
 */
const SPAN = /^(\d{1,5})(m|h|d)$/;
const NAMED: Record<string, string> = { today: 'today', yesterday: 'yesterday', thisWeek: 'this week', thisMonth: 'this month' };

export interface CustomRange { from: string; to: string }

export const customOf = (token: string | undefined): CustomRange | null => {
  const [from, to, rest] = String(token ?? '').split('..');
  if (rest !== undefined || !parseWall(from) || !parseWall(to)) return null;
  return { from: from.trim(), to: to.trim() };
};

export const customToken = (range: CustomRange): string => `${range.from}..${range.to}`;

export const isRangeToken = (token: unknown): token is string =>
  typeof token === 'string' && (SPAN.test(token) || token in NAMED || token === 'prevMonth' || customOf(token) !== null);

/** A short duration token is what a 'short' format publishes as its value. */
const isShort = (token: string): boolean => SPAN.test(token);

const zoneOf = (time: HeaderTime): string => (time.timeZone && time.timeZone.trim()) || DEFAULT_ZONE;

/** The chart grammar text of a token. */
export const specText = (token: string, zone = DEFAULT_ZONE, now = Date.now()): string => {
  const span = SPAN.exec(token);
  if (span) return `last ${span[1]} ${({ m: 'minutes', h: 'hours', d: 'days' } as const)[span[2] as 'm' | 'h' | 'd']}`;
  if (token in NAMED) return NAMED[token];
  if (token === 'prevMonth') {
    return `between ${dateText(wallOf(startOfMonth(now, zone, 1), zone))} and ${dateText(wallOf(startOfMonth(now, zone, 0), zone))}`;
  }
  const custom = customOf(token);
  return custom ? `between ${custom.from} and ${custom.to}` : '';
};

/** The token a grammar text stands for (the converter's reading of an existing range filter), or null. */
export const tokenOfSpec = (text: string): string | null => {
  const t = String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const last = /^last (\d{1,5}) (minute|hour|day)s?$/.exec(t);
  if (last) return `${last[1]}${last[2][0]}`;
  const named = Object.entries(NAMED).find(([, v]) => v === t);
  return named ? named[0] : null;
};

/** The bounds of a token: [from, to) as instants, computed like the chart server (TimeWindow.java). */
export const boundsOf = (token: string, zone = DEFAULT_ZONE, now = Date.now()): { from: number; to: number } | null => {
  const span = SPAN.exec(token);
  if (span) {
    const n = Number(span[1]);
    if (span[2] === 'm') return { from: now - n * 60_000, to: now };
    if (span[2] === 'h') return { from: now - n * 3_600_000, to: now };
    return { from: startOfDay(now, zone, n - 1), to: now };
  }
  switch (token) {
    case 'today': return { from: startOfDay(now, zone), to: startOfDay(now, zone, -1) };
    case 'yesterday': return { from: startOfDay(now, zone, 1), to: startOfDay(now, zone) };
    case 'thisWeek': { const from = startOfWeek(now, zone); return { from, to: startOfDay(from, zone, -7) }; }
    case 'thisMonth': return { from: startOfMonth(now, zone), to: startOfMonth(now, zone, -1) };
    case 'prevMonth': return { from: startOfMonth(now, zone, 1), to: startOfMonth(now, zone) };
    default: break;
  }
  const custom = customOf(token);
  if (!custom) return null;
  const from = instantOf(parseWall(custom.from)!, zone);
  const to = instantOf(parseWall(custom.to)!, zone);
  return to > from ? { from, to } : null;
};

/** Relative ranges move with the clock; their bounds are recomputed while the page is open. */
export const isRelative = (token: string | undefined): boolean => !!token && (SPAN.test(token) || token in NAMED || token === 'prevMonth');

export const rangesOf = (time: HeaderTime): string[] => {
  const list = Array.isArray(time.ranges) && time.ranges.length ? time.ranges.filter(isRangeToken) : DEFAULT_RANGES;
  return list.length ? list : DEFAULT_RANGES;
};

export const defaultTimeOf = (time: HeaderTime): string => {
  const ranges = rangesOf(time);
  return isRangeToken(time.defaultValue) ? time.defaultValue : ranges.includes('24h') ? '24h' : ranges[0];
};

/** The value the binding of chart time ranges reads: the range itself when it is grammar text, else N.spec. */
export const timeBindingOf = (time: HeaderTime): string => (time.format === 'short' ? `${time.name}.spec` : time.name);

/** The page filter values a time token publishes (see the file comment). */
export const timeValues = (time: HeaderTime, token: string, now = Date.now()): Record<string, string> => {
  const zone = zoneOf(time);
  const spec = specText(token, zone, now);
  const bounds = boundsOf(token, zone, now);
  const out: Record<string, string> = {
    [time.name]: time.format === 'short' && isShort(token) ? token : spec,
    [`${time.name}.spec`]: spec
  };
  if (bounds) {
    out[`${time.name}.from`] = isoUtc(bounds.from);
    out[`${time.name}.to`] = isoUtc(bounds.to);
  }
  return out;
};

/** A custom range around the current one (the picker's starting point): wall times in the zone. */
export const customAround = (time: HeaderTime, token: string, now = Date.now()): CustomRange => {
  const zone = zoneOf(time);
  const bounds = boundsOf(token, zone, now) || { from: startOfDay(now, zone, 6), to: now };
  return { from: wallText(wallOf(bounds.from, zone)), to: wallText(wallOf(bounds.to, zone)) };
};

/** A custom range over two instants, in wall minutes of the time range's zone (at least two minutes). */
export const tokenOfBounds = (time: HeaderTime, from: number, to: number): string => {
  const zone = zoneOf(time);
  const start = Math.floor(from / 60_000) * 60_000;
  const end = Math.max(start + 120_000, Math.ceil(to / 60_000) * 60_000);
  return customToken({ from: wallText(wallOf(start, zone)), to: wallText(wallOf(end, zone)) });
};

/** Twice the range around its middle, never past now (the header's "zoom out"). */
export const zoomedOut = (time: HeaderTime, token: string, now = Date.now()): string => {
  const bounds = boundsOf(token, zoneOf(time), now);
  if (!bounds) return token;
  const span = bounds.to - bounds.from;
  const to = Math.min(now, bounds.to + span / 2);
  return tokenOfBounds(time, to - span * 2, to);
};

// ------------------------------------------------------------------------------------------------------------- live

export const liveOptionsOf = (live: HeaderLive): string[] => {
  const list = Array.isArray(live.options) && live.options.length ? live.options.filter(o => o === 'off' || liveIntervalOf(o) !== null) : DEFAULT_LIVE;
  return list.length ? list : DEFAULT_LIVE;
};

export const defaultLiveOf = (live: HeaderLive): string => {
  const options = liveOptionsOf(live);
  return live.defaultValue && options.includes(live.defaultValue) ? live.defaultValue : options.includes('off') ? 'off' : options[0];
};

// ---------------------------------------------------------------------------------------------------------- values

/** Every page filter value the header publishes for a state. */
export const publishedValues = (def: PageFiltersDef, state: HeaderState, now = Date.now()): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const f of def.filters || []) out[f.name] = state.values[f.name] ?? '';
  if (def.live) out[def.live.name] = state.live ?? defaultLiveOf(def.live);
  if (def.time) Object.assign(out, timeValues(def.time, state.time ?? defaultTimeOf(def.time), now));
  return out;
};

/** The names a query can read from the header (${filter.<name>}), for page checks and pickers. */
export const headerFilterNames = (def: PageFiltersDef | null): string[] => {
  if (!def) return [];
  const names = (def.filters || []).map(f => f.name);
  if (def.live) names.push(def.live.name);
  if (def.time) names.push(def.time.name, `${def.time.name}.spec`, `${def.time.name}.from`, `${def.time.name}.to`);
  return names;
};

/** Options of a select filter as {value, label} (a list of texts and a {value,label} list are both allowed). */
export const staticOptions = (f: HeaderFilter): Array<{ value: string; label: string }> =>
  (f.options || []).map(o => typeof o === 'string'
    ? { value: o, label: o }
    : { value: String(o?.value ?? ''), label: String(o?.label ?? o?.value ?? '') });

/** Options from a page query's rows: valueField / labelField, by default the first and second column. */
export const queryOptions = (rows: unknown, valueField?: string, labelField?: string): Array<{ value: string; label: string }> => {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter(r => r && typeof r === 'object')
    .map((r: any) => {
      const keys = Object.keys(r);
      const value = r[valueField || keys[0]];
      const label = r[labelField || keys[1] || keys[0]];
      return { value: value === null || value === undefined ? '' : String(value), label: label === null || label === undefined ? '' : String(label) };
    });
};

export const isSelect = (f: HeaderFilter): boolean =>
  f.type === 'select' || (!f.type && (!!f.options?.length || !!f.optionsSource || !!f.optionsQuery));

export const mustChoose = (f: HeaderFilter): boolean => f.required === true || f.allowAll === false;
