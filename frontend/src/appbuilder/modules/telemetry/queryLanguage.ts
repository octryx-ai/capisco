/**
 * The search language of the log and trace views: `service:payment -host:pay-1 "timed out" duration>500ms`. Field
 * tokens become filters (a leading minus excludes), quoted or bare words the text search. One query text is the whole
 * state, so facets and detail actions edit the same text the viewer sees.
 */

export interface ParsedQuery {
  text: string;
  include: Record<string, string[]>;
  exclude: Record<string, string[]>;
  traceId?: string;
  minDurationMs?: number;
}

const ALIAS: Record<string, string> = { level: 'severity', sev: 'severity', svc: 'service', op: 'name', operation: 'name' };
const TOKEN = /(-?)([A-Za-z_][\w.\-/]*)(:|>=|>)("(?:[^"\\]|\\.)*"|\S*)|"((?:[^"\\]|\\.)*)"?|(\S+)/g;
const DURATION = /^(\d+(?:\.\d+)?)(us|µs|ms|s|m)?$/;

const unquote = (v: string) => (v.startsWith('"') ? v.slice(1, v.endsWith('"') && v.length > 1 ? -1 : undefined).replace(/\\"/g, '"') : v);
const quote = (v: string) => (/[\s"]/.test(v) || v === '' ? `"${v.replace(/"/g, '\\"')}"` : v);

export const fieldOf = (name: string): string => ALIAS[name.toLowerCase()] || name;

const durationMs = (text: string): number | undefined => {
  const m = DURATION.exec(text.trim());
  if (!m) return undefined;
  const n = Number(m[1]);
  return ({ us: n / 1000, µs: n / 1000, ms: n, s: n * 1000, m: n * 60000 } as Record<string, number>)[m[2] || 'ms'];
};

export const parseQuery = (query: string): ParsedQuery => {
  const out: ParsedQuery = { text: '', include: {}, exclude: {} };
  const words: string[] = [];
  for (const m of query.matchAll(TOKEN)) {
    if (m[2]) {
      const field = fieldOf(m[2]);
      const value = unquote(m[4] || '');
      if (field === 'duration' && m[3] !== ':') { out.minDurationMs = durationMs(value); continue; }
      if (field === 'trace' || field === 'traceId') { out.traceId = value; continue; }
      if (m[3] !== ':' || !value) continue;
      const target = m[1] ? out.exclude : out.include;
      target[field] = [...(target[field] || []), value];
    } else if (m[5] !== undefined) words.push(m[5].replace(/\\"/g, '"'));
    else if (m[6]) words.push(m[6]);
  }
  out.text = words.join(' ').trim();
  return out;
};

const tokenFor = (field: string, value: string, exclude: boolean) => `${exclude ? '-' : ''}${field}:${quote(value)}`;

/** The query with `field:value` switched on or off (and its opposite removed); clicking a facet twice clears it. */
export const toggleToken = (query: string, field: string, value: string, exclude = false): string => {
  const kept: string[] = [];
  let had = false;
  for (const m of query.matchAll(TOKEN)) {
    if (m[2] && m[3] === ':' && fieldOf(m[2]) === field && unquote(m[4] || '') === value) {
      if (!!m[1] === exclude) had = true;
      continue;
    }
    kept.push(m[0]);
  }
  if (!had) kept.push(tokenFor(field, value, exclude));
  return kept.join(' ');
};

/** The query without any token of these fields. */
export const withoutFields = (query: string, fields: string[]): string =>
  [...query.matchAll(TOKEN)].filter((m) => !(m[2] && fields.includes(fieldOf(m[2])))).map((m) => m[0]).join(' ');

export interface Suggestion { insert: string; label: string; detail?: string }

/**
 * Suggestions for the word at the caret: field names while it has no colon, then the field's known values with their
 * counts. `replaceFrom` is where the word starts.
 */
export const suggest = (query: string, caret: number, fields: string[], valuesOf: (field: string) => { value: string; count?: number }[]):
  { replaceFrom: number; items: Suggestion[] } => {
  const before = query.slice(0, caret);
  const start = before.search(/\S*$/);
  const word = before.slice(start);
  const neg = word.startsWith('-') ? '-' : '';
  const body = word.slice(neg.length);
  const colon = body.indexOf(':');
  if (colon < 0) {
    if (!body) return { replaceFrom: start, items: [] };
    const items = fields.filter((f) => f.toLowerCase().startsWith(body.toLowerCase()) && f !== body)
      .slice(0, 8).map((f) => ({ insert: `${neg}${f}:`, label: `${f}:` }));
    return { replaceFrom: start, items };
  }
  const field = fieldOf(body.slice(0, colon));
  const prefix = unquote(body.slice(colon + 1)).toLowerCase();
  const items = valuesOf(field).filter((v) => v.value.toLowerCase().includes(prefix) && v.value !== '' && v.value.toLowerCase() !== prefix)
    .slice(0, 10).map((v) => ({ insert: `${tokenFor(field, v.value, !!neg)} `, label: v.value, detail: v.count !== undefined ? String(v.count) : undefined }));
  return { replaceFrom: start, items };
};
