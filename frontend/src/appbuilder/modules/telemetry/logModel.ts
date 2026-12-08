/** Ranges a log or trace view offers, as the providers read them. */
export const RANGES = [
  { key: '-15m', label: 'Last 15 minutes' },
  { key: '-1h', label: 'Last hour' },
  { key: '-6h', label: 'Last 6 hours' },
  { key: '-24h', label: 'Last 24 hours' },
  { key: '-7d', label: 'Last 7 days' }
];

export type Tone = 'critical' | 'warning' | 'info' | 'muted';

export interface LogRow {
  time: string;
  severity: string;
  service: string;
  body: string;
  trace_id?: string;
  span_id?: string;
  host?: string;
  attributes?: unknown;
  resource?: unknown;
}

/** The value of a column of a log line: a top-level field, attr.<key> or resource.<key>. */
export const cellOf = (row: LogRow, field: string): string => {
  if (field.startsWith('attr.')) return attributePairs(row.attributes).find(([k]) => k === field.slice(5))?.[1] ?? '';
  if (field.startsWith('resource.')) return attributePairs(row.resource).find(([k]) => k === field.slice(9))?.[1] ?? '';
  const v = (row as unknown as Record<string, unknown>)[field];
  return v === undefined || v === null ? '' : String(v);
};

/** Chart colours of the severity tones, from the chart theme so both light and dark read. */
export const toneColor = (tone: Tone, theme: { status: { critical: string; warning: string }; sequential: string[]; deemphasis: string }) =>
  tone === 'critical' ? theme.status.critical : tone === 'warning' ? theme.status.warning : tone === 'info' ? theme.sequential[5] : theme.deemphasis;

/** The tone of a severity text (OpenTelemetry names, syslog names, numbers as text). */
export const severityTone = (severity: string): Tone => {
  const s = String(severity || '').toUpperCase();
  if (/^(FATAL|CRIT|CRITICAL|ALERT|EMERG|ERROR|ERR)/.test(s)) return 'critical';
  if (/^(WARN|WARNING)/.test(s)) return 'warning';
  if (/^(INFO|NOTICE)/.test(s)) return 'info';
  return 'muted';
};

/** Severities in reading order, most severe first; unknown ones after. */
export const severityOrder = (a: string, b: string): number => {
  const rank = (s: string) => ({ critical: 0, warning: 1, info: 2, muted: 3 })[severityTone(s)];
  return rank(a) - rank(b) || a.localeCompare(b);
};

/** The text split around case-insensitive matches of the search, for highlighting. */
export const highlight = (text: string, search: string): { text: string; hit: boolean }[] => {
  const needle = search.trim().toLowerCase();
  if (!needle) return [{ text, hit: false }];
  const out: { text: string; hit: boolean }[] = [];
  const lower = text.toLowerCase();
  let at = 0;
  for (let i = lower.indexOf(needle); i >= 0 && out.length < 200; i = lower.indexOf(needle, at)) {
    if (i > at) out.push({ text: text.slice(at, i), hit: false });
    out.push({ text: text.slice(i, i + needle.length), hit: true });
    at = i + needle.length;
  }
  if (at < text.length) out.push({ text: text.slice(at), hit: false });
  return out;
};

export interface Facet {
  field: string;
  values: { value: string; count: number }[];
}

/** Facet rows (field, value, count) grouped per field in the order the widget lists the fields. */
export const groupFacets = (rows: Record<string, any>[], fields: string[]): Facet[] =>
  fields.map((field) => ({
    field,
    values: rows
      .filter((r) => r.field === field)
      .map((r) => ({ value: String(r.value ?? ''), count: Number(r.count) || 0 }))
  }));

/** A readable name for a facet field: severity, service, host, attr.http.route -> http.route. */
export const fieldLabel = (field: string): string =>
  field.startsWith('attr.') ? field.slice(5) : field.startsWith('resource.') ? field.slice(9) : field;

export interface HistogramBar {
  start: number;
  total: number;
  parts: { severity: string; count: number }[];
}

/** Histogram rows (time, severity, count) as one bar per bucket with its parts, most severe at the bottom. */
export const histogramBars = (rows: Record<string, any>[]): HistogramBar[] => {
  const byStart = new Map<number, HistogramBar>();
  rows.forEach((r) => {
    const start = Date.parse(String(r.time));
    if (Number.isNaN(start)) return;
    const bar = byStart.get(start) || { start, total: 0, parts: [] };
    const count = Number(r.count) || 0;
    bar.total += count;
    bar.parts.push({ severity: String(r.severity ?? ''), count });
    byStart.set(start, bar);
  });
  const bars = [...byStart.values()].sort((a, b) => a.start - b.start);
  bars.forEach((b) => b.parts.sort((x, y) => severityOrder(x.severity, y.severity)));
  return bars;
};

/** Include or exclude a value; clicking the same value again removes it. */
export const toggleFilter = (filters: Record<string, string[]>, field: string, value: string): Record<string, string[]> => {
  const current = filters[field] || [];
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
  const out = { ...filters, [field]: next };
  if (!next.length) delete out[field];
  return out;
};

/** A map of attributes as sorted key-value pairs. */
export const attributePairs = (value: unknown): [string, string][] => {
  let map: unknown = value;
  if (typeof value === 'string') {
    try { map = JSON.parse(value); } catch { return []; }
  }
  if (!map || typeof map !== 'object' || Array.isArray(map)) return [];
  return Object.entries(map as Record<string, unknown>)
    .map(([k, v]) => [k, String(v ?? '')] as [string, string])
    .sort(([a], [b]) => a.localeCompare(b));
};

/** "14:05:03.120" in the viewer's zone; the date only when it is not today. */
export const logTime = (iso: string, now: Date = new Date()): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay ? time : `${pad(d.getDate())}.${pad(d.getMonth() + 1)}. ${time}`;
};
