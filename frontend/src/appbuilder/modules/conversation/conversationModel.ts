import { safeUrl } from '../../utils/safeHtml';

/** What an entry is: a received message, a sent message, an internal note or a system event. */
export type EntryKind = 'in' | 'out' | 'note' | 'event';
export type Visibility = 'public' | 'internal';
export type EntryFilter = 'all' | 'messages' | 'notes' | 'events';

export interface Attachment {
  name: string;
  url: string;
}

export interface ConversationEntry {
  id: string;
  time: number | null;
  rawTime: unknown;
  kind: EntryKind;
  author: string;
  address: string;
  recipients: string[];
  subject: string;
  body: string;
  visibility: Visibility;
  attachments: Attachment[];
  parentId: string;
  /** The query row itself, for ${entry.column} in the workflow input. */
  row: Record<string, any>;
}

/** Which row column feeds which entry field; the defaults are the createNew() values. */
export interface FieldMap {
  idField: string;
  timeField: string;
  kindField: string;
  authorField: string;
  addressField: string;
  recipientsField: string;
  subjectField: string;
  bodyField: string;
  visibilityField: string;
  attachmentsField: string;
  parentField: string;
}

export const DEFAULT_FIELDS: FieldMap = {
  idField: 'id',
  timeField: 'created_at',
  kindField: 'kind',
  authorField: 'author',
  addressField: 'author_address',
  recipientsField: 'recipients',
  subjectField: 'subject',
  bodyField: 'body',
  visibilityField: 'visibility',
  attachmentsField: 'attachments',
  parentField: 'parent_id'
};

const KIND_WORDS: Record<string, EntryKind> = {
  in: 'in', inbound: 'in', incoming: 'in', received: 'in', message_in: 'in',
  out: 'out', outbound: 'out', outgoing: 'out', sent: 'out', message_out: 'out', reply: 'out',
  note: 'note', internal: 'note', internal_note: 'note', comment: 'note',
  event: 'event', system: 'event', activity: 'event', change: 'event'
};

/** The field map of a widget's properties: an empty setting falls back to the default column name. */
export const fieldMapOf = (props: Record<string, any>): FieldMap =>
  Object.fromEntries(
    Object.entries(DEFAULT_FIELDS).map(([key, fallback]) => [key, String(props?.[key] ?? '').trim() || fallback])
  ) as unknown as FieldMap;

/** Optional own words for kinds, a JSON object such as {"customer":"in","agent":"out"}. */
export const parseKindMap = (raw: unknown): Record<string, EntryKind> => {
  try {
    const parsed = typeof raw === 'string' ? (raw.trim() ? JSON.parse(raw) : {}) : raw || {};
    const out: Record<string, EntryKind> = {};
    Object.entries(parsed as Record<string, unknown>).forEach(([word, kind]) => {
      const known = KIND_WORDS[String(kind).toLowerCase()];
      if (known) out[word.trim().toLowerCase()] = known;
    });
    return out;
  } catch {
    return {};
  }
};

/** The kind of a row value; unknown values count as received messages. */
export const entryKind = (raw: unknown, kindMap: Record<string, EntryKind> = {}): EntryKind => {
  const word = String(raw ?? '').trim().toLowerCase();
  return kindMap[word] || KIND_WORDS[word] || 'in';
};

/** Notes are always internal; other entries are internal when the row says internal, private or true. */
export const entryVisibility = (raw: unknown, kind: EntryKind): Visibility => {
  if (kind === 'note') return 'internal';
  const word = String(raw ?? '').trim().toLowerCase();
  return ['internal', 'private', 'true', '1', 'yes'].includes(word) ? 'internal' : 'public';
};

/** Recipients from an array, a JSON array text or a comma or semicolon separated text. */
export const parseRecipients = (raw: unknown): string[] => {
  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      list = Array.isArray(parsed) ? parsed : [];
    } catch {
      list = [];
    }
  } else if (raw !== null && raw !== undefined) list = String(raw).split(/[,;]/);
  return list.map(r => String(r ?? '').trim()).filter(Boolean);
};

/** Attachments as name + link; entries whose link is not http(s), mailto or relative are dropped. */
export const parseAttachments = (raw: unknown): Attachment[] => {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = raw.trim() ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list.flatMap(item => {
    const url = safeUrl(typeof item === 'string' ? item : (item as any)?.url);
    if (!url) return [];
    const name = String((item as any)?.name || url.split('/').pop() || url);
    return [{ name, url }];
  });
};

/** Milliseconds of a time value: ISO text, 'YYYY-MM-DD HH:mm:ss', epoch seconds or milliseconds. */
export const entryTime = (raw: unknown): number | null => {
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const text = String(raw).trim();
  if (/^-?\d+(?:\.\d+)?$/.test(text)) {
    const n = Number(text);
    return Math.abs(n) < 10000000000 ? n * 1000 : n;
  }
  const parsed = Date.parse(/^\d{4}-\d{2}-\d{2} \d/.test(text) ? text.replace(' ', 'T') : text);
  return Number.isFinite(parsed) ? parsed : null;
};

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

/** Rows of the page query as conversation entries, in the order the query returned them. */
export const mapEntries = (rows: Record<string, any>[], fields: FieldMap, kindMap: Record<string, EntryKind> = {}): ConversationEntry[] =>
  (Array.isArray(rows) ? rows : []).map((row, index) => {
    const kind = entryKind(row?.[fields.kindField], kindMap);
    return {
      id: text(row?.[fields.idField]) || `row-${index}`,
      time: entryTime(row?.[fields.timeField]),
      rawTime: row?.[fields.timeField],
      kind,
      author: text(row?.[fields.authorField]),
      address: text(row?.[fields.addressField]),
      recipients: parseRecipients(row?.[fields.recipientsField]),
      subject: text(row?.[fields.subjectField]),
      body: text(row?.[fields.bodyField]),
      visibility: entryVisibility(row?.[fields.visibilityField], kind),
      attachments: parseAttachments(row?.[fields.attachmentsField]),
      parentId: text(row?.[fields.parentField]),
      row: row || {}
    };
  });

const normalRole = (role: string) => String(role).trim().toUpperCase().replace(/^ROLE_/, '');

/** True when the user holds one of the roles (comma list, ROLE_ prefix ignored) for which internal entries are hidden. */
export const hidesInternal = (hiddenForRoles: unknown, userRoles: string[]): boolean => {
  const listed = String(hiddenForRoles || '').split(',').map(normalRole).filter(Boolean);
  if (!listed.length) return false;
  const own = (userRoles || []).map(normalRole);
  return listed.some(role => own.includes(role));
};

/** The entries a user may see in the browser; the page query has to filter the same way on the server. */
export const visibleEntries = (entries: ConversationEntry[], hideInternal: boolean): ConversationEntry[] =>
  hideInternal ? entries.filter(e => e.visibility !== 'internal') : entries;

export const matchesFilter = (entry: ConversationEntry, filter: EntryFilter): boolean =>
  filter === 'all' ||
  (filter === 'messages' && (entry.kind === 'in' || entry.kind === 'out')) ||
  (filter === 'notes' && entry.kind === 'note') ||
  (filter === 'events' && entry.kind === 'event');

/** Sorted by time (entries without a time keep their query order at the end of the oldest-first list). */
export const sortEntries = (entries: ConversationEntry[], order: 'asc' | 'desc'): ConversationEntry[] => {
  const indexed = entries.map((entry, index) => ({ entry, index }));
  indexed.sort((a, b) => {
    const ta = a.entry.time ?? Number.MAX_SAFE_INTEGER;
    const tb = b.entry.time ?? Number.MAX_SAFE_INTEGER;
    return ta === tb ? a.index - b.index : ta - tb;
  });
  const sorted = indexed.map(i => i.entry);
  return order === 'desc' ? sorted.reverse() : sorted;
};

/** Local calendar day of a time, as 'YYYY-MM-DD', or '' without a time. */
export const dayKey = (time: number | null): string => {
  if (time === null) return '';
  const d = new Date(time);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** The newest entry with a time, else the last one the query returned. */
export const latestEntry = (entries: ConversationEntry[]): ConversationEntry | null =>
  entries.reduce<ConversationEntry | null>((best, e) => (!best || (e.time ?? -Infinity) >= (best.time ?? -Infinity) ? e : best), null);

/** Up to two initials of a name, or of the mailbox part of an address. */
export const initials = (author: string, address = ''): string => {
  const source = (author || address.split('@')[0] || '?').replace(/[^\p{L}\p{N}\s._-]/gu, ' ');
  const words = source.split(/[\s._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || '?').slice(0, 2);
  return letters.toUpperCase();
};
