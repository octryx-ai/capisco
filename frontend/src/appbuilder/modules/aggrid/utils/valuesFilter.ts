/**
 * The value-list column filter ("values"): tick the values a column may show. Why it exists: a column such
 * as "recommendation" holds three values, an outcome column five letters - and the grid offered only
 * "Contains" and a free text field.
 */
import type { ColumnConfig, ValueMapping } from '../shared/types';

export type FilterValue = string | number | null;

export interface ValuesModel {
  filterType: 'set';
  values: FilterValue[];
}

/** More distinct values than this and the list falls back to a text condition. */
export const VALUES_CAP = 200;

/** Up to this many recurring values a column gets the list by default. */
export const AUTO_VALUES_MAX = 20;

/** The column setting in the properties panel. */
export type FilterKind = 'auto' | 'values' | 'text' | 'number' | 'date';

export const FILTER_KINDS: FilterKind[] = ['auto', 'values', 'text', 'number', 'date'];

/** The key of the "(empty)" entry: NULL and the empty string land there. */
export const EMPTY_KEY = '\u0000empty';

/**
 * The grouping key of a value: case does not make another value (the SQL
 * compares LOWER(...)); NULL and '' share the empty entry.
 */
export const valueKey = (value: unknown): string => {
  if (value === null || value === undefined) return EMPTY_KEY;
  const text = String(value);
  return text === '' ? EMPTY_KEY : text.toLowerCase();
};

const isEmpty = (value: unknown): boolean => valueKey(value) === EMPTY_KEY;

/** One line of the list. */
export interface ValueEntry {
  key: string;
  /** What the model gets when the line is ticked: the value and its aliases. */
  values: FilterValue[];
  /** The value the line is drawn with (the cell renderer gets it as `value`). */
  sample: FilterValue;
  /** Rows with this value; undefined when unknown (mapping list, server-paged). */
  count?: number;
  /** Lower-cased text the search box looks in. */
  search: string;
  empty?: boolean;
}

/** A counted value. */
export interface ValueCount {
  value: FilterValue;
  count: number;
}

/** A mapping entry, local or from a mapping list (same shape for the lookup). */
export interface MappingLike {
  sourceValue?: string;
  sourceValues?: string[];
  displayValue?: string;
  textValue?: string;
  isActive?: boolean;
  sortOrder?: number;
}

const asFilterValue = (value: unknown): FilterValue =>
  value === null || value === undefined ? null
    : typeof value === 'number' && Number.isFinite(value) ? value
      : typeof value === 'boolean' ? String(value) : String(value);

/**
 * Entries of a mapping, in the order the builder gave them. Local mappings first, then the list - the same
 * precedence as the cell renderer: a value the local mapping already answers is not offered twice.
 */
export const entriesFromMappings = (
  local: MappingLike[] | undefined,
  listItems: MappingLike[] | undefined,
  label: (item: MappingLike) => string = item => String(item.displayValue ?? item.sourceValue ?? '')
): ValueEntry[] => {
  const seen = new Set<string>();
  const entries: ValueEntry[] = [];
  const add = (item: MappingLike) => {
    const sources = [item.sourceValue, ...(Array.isArray(item.sourceValues) ? item.sourceValues : [])]
      .filter((v): v is string => v !== undefined && v !== null && String(v) !== '')
      .map(v => String(v));
    const fresh = sources.filter(v => !seen.has(valueKey(v)));
    if (fresh.length === 0) return;
    fresh.forEach(v => seen.add(valueKey(v)));
    entries.push({
      key: valueKey(fresh[0]),
      values: fresh,
      sample: fresh[0],
      search: [label(item), item.textValue, ...fresh].filter(Boolean).join(' ').toLowerCase()
    });
  };
  (local || []).forEach(add);
  [...(listItems || [])]
    .filter(item => item && item.isActive !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .forEach(add);
  return entries;
};

/** Count the values of a column; NULL and '' together form the empty entry. */
export const countValues = (values: Iterable<unknown>): ValueCount[] => {
  const byKey = new Map<string, ValueCount>();
  for (const raw of values) {
    // NULL and '' are counted apart (the SQL needs both when ticked) and meet in the empty entry.
    const key = raw === '' ? '\u0000blank' : valueKey(raw);
    const known = byKey.get(key);
    if (known) known.count += 1;
    else byKey.set(key, { value: raw === '' ? '' : asFilterValue(raw), count: 1 });
  }
  return [...byKey.values()];
};

/** Numbers by size, text alphabetically (numbers inside text by size, "2" before "10"). */
const compareValues = (a: FilterValue, b: FilterValue): number =>
  typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });

/**
 * The list for a column.
 *
 * @param mapped entries of the column's mapping, [] without one
 * @param counted the counted values (rows the tile holds, or the server's
 *        GROUP BY); undefined when no counts are available
 * @param selected values of the current model - a ticked value the list would
 *        not offer stays in it, otherwise it could not be unticked
 * @param text plain text of a value for the search (formatted / tenant name)
 */
export const buildEntries = (
  mapped: ValueEntry[],
  counted: ValueCount[] | undefined,
  selected: FilterValue[] = [],
  text: (value: FilterValue) => string = value => String(value ?? '')
): ValueEntry[] => {
  const entries = mapped.map(entry => ({ ...entry, values: [...entry.values], count: counted ? 0 : undefined }));
  const owner = new Map<string, ValueEntry>();
  entries.forEach(entry => entry.values.forEach(v => owner.set(valueKey(v), entry)));

  let empty: ValueEntry | undefined;
  const extra: ValueEntry[] = [];
  const take = (value: FilterValue, count: number | undefined) => {
    const key = valueKey(value);
    if (key === EMPTY_KEY) {
      empty = empty ?? { key: EMPTY_KEY, values: [], sample: null, search: '', empty: true, count: counted ? 0 : undefined };
      const own: FilterValue = value === '' ? '' : null;
      if (!empty.values.includes(own)) empty.values.push(own);
      if (count !== undefined) empty.count = (empty.count ?? 0) + count;
      return;
    }
    const entry = owner.get(key);
    if (entry) {
      if (count !== undefined) entry.count = (entry.count ?? 0) + count;
      return;
    }
    const fresh: ValueEntry = { key, values: [value], sample: value, count, search: `${text(value)} ${String(value)}`.toLowerCase() };
    owner.set(key, fresh);
    extra.push(fresh);
  };
  (counted || []).forEach(c => take(c.value, c.count));
  selected.forEach(value => { if (!owner.has(valueKey(value)) || valueKey(value) === EMPTY_KEY) take(value, undefined); });

  extra.sort((a, b) => compareValues(a.sample, b.sample));
  // The empty entry is always offered - "show me the rows without a value" is
  // one of the questions this filter exists for, also when the visible rows
  // happen to have none.
  if (!empty) empty = { key: EMPTY_KEY, values: [null], sample: null, search: '', empty: true, count: counted ? 0 : undefined };
  else if (!empty.values.includes(null)) empty.values.unshift(null);
  return [...entries, ...extra, empty];
};

/** Which entries the model ticks. Without a model: all of them. */
export const selectedKeys = (model: ValuesModel | null | undefined, entries: ValueEntry[]): Set<string> => {
  if (!model || !Array.isArray(model.values)) return new Set(entries.map(e => e.key));
  const wanted = new Set(model.values.map(valueKey));
  return new Set(entries.filter(e => e.values.some(v => wanted.has(valueKey(v)))).map(e => e.key));
};

/** The model for a selection; null when everything is ticked (= no filter). */
export const modelFromSelection = (entries: ValueEntry[], keys: Set<string>): ValuesModel | null => {
  if (entries.length > 0 && entries.every(e => keys.has(e.key))) return null;
  const values: FilterValue[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!keys.has(entry.key)) continue;
    for (const v of entry.values) {
      const id = v === null ? '\u0000null' : `${typeof v}:${v}`;
      if (!seen.has(id)) { seen.add(id); values.push(v); }
    }
  }
  return { filterType: 'set', values };
};

/** Text the search finds an entry by. */
export const matchesSearch = (entry: ValueEntry, search: string, emptyLabel: string): boolean => {
  const needle = search.trim().toLowerCase();
  if (!needle) return true;
  return (entry.empty ? emptyLabel.toLowerCase() : entry.search).includes(needle);
};

// ------------------------------------------------------------ evaluation in the browser

const textPasses = (kind: string, needle: unknown, cell: unknown): boolean => {
  const blank = cell === null || cell === undefined || String(cell).trim() === '';
  if (kind === 'blank') return blank;
  if (kind === 'notBlank') return !blank;
  const n = String(needle ?? '').toLowerCase();
  if (blank) return kind === 'notEqual' || kind === 'notContains';
  const c = String(cell).toLowerCase();
  switch (kind) {
    case 'contains': return c.includes(n);
    case 'notContains': return !c.includes(n);
    case 'equals': return c === n;
    case 'notEqual': return c !== n;
    case 'startsWith': return c.startsWith(n);
    case 'endsWith': return c.endsWith(n);
    default: return true;
  }
};

const numberPasses = (kind: string, from: unknown, to: unknown, cell: unknown): boolean => {
  const blank = cell === null || cell === undefined || String(cell).trim() === '';
  if (kind === 'blank') return blank;
  if (kind === 'notBlank') return !blank;
  if (blank) return false;
  const c = Number(cell), a = Number(from), b = Number(to);
  switch (kind) {
    case 'equals': return c === a;
    case 'notEqual': return c !== a;
    case 'greaterThan': return c > a;
    case 'greaterThanOrEqual': return c >= a;
    case 'lessThan': return c < a;
    case 'lessThanOrEqual': return c <= a;
    case 'inRange': return c > a && c < b;
    default: return true;
  }
};

/**
 * Does a cell pass a set model? The same rule as the SQL (filterModel.setCondition):
 * NULL matches a ticked null, '' a ticked ''; a list of numbers only compares
 * numerically, anything else as text ignoring case.
 */
export const setPasses = (values: FilterValue[], cell: unknown): boolean => {
  if (cell === null || cell === undefined) return values.some(v => v === null);
  const numericOnly = values.every(v => v === null || typeof v === 'number');
  const text = String(cell).toLowerCase();
  return values.some(v => v !== null && (numericOnly
    ? String(cell).trim() !== '' && Number(cell) === v
    : String(v).toLowerCase() === text));
};

/**
 * Does a cell pass the column's model? The value-list filter can also hold a
 * text or number condition: from its own fallback (too many values), or
 * from a model set before the column had the list (URL, older state).
 */
export const modelPasses = (model: any, cell: unknown): boolean => {
  if (!model || typeof model !== 'object') return true;
  const family = String(model.filterType ?? '');
  if (family === 'set') return Array.isArray(model.values) ? setPasses(model.values, cell) : true;
  const parts: any[] = Array.isArray(model.conditions) ? model.conditions : [model.condition1, model.condition2].filter(Boolean);
  if (model.operator && parts.length > 0) {
    const results = parts.map(part => modelPasses({ filterType: family, ...part }, cell));
    return String(model.operator).toUpperCase() === 'OR' ? results.some(Boolean) : results.every(Boolean);
  }
  if (family === 'text') return textPasses(String(model.type ?? ''), model.filter, cell);
  if (family === 'number') return numberPasses(String(model.type ?? ''), model.filter, model.filterTo, cell);
  return true;
};

// ------------------------------------------------------------ the server's distinct values

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * The GROUP BY around the tile's statement: each value of the column once, with its row count, under the
 * OTHER column filters. The column name cannot be a parameter and is checked like everywhere in the filter
 * path; the condition comes from toSqlFilter with its values as parameters.
 */
export const distinctValuesSql = (base: string, field: string, where: string): string | null => {
  if (!IDENTIFIER.test(field)) return null;
  const column = `"${field}"`;
  return [
    `SELECT ${column}, COUNT(*) AS "__count" FROM (\n${base}\n) AS __dv`,
    where ? `WHERE ${where}` : '',
    `GROUP BY ${column} LIMIT ${VALUES_CAP + 1}`
  ].filter(Boolean).join('\n');
};

/** Read the GROUP BY answer; capped when the server returned more than the cap. */
export const readDistinctRows = (rows: any[], field: string): { values: ValueCount[]; capped: boolean } => {
  const list = Array.isArray(rows) ? rows : [];
  const values = list.slice(0, VALUES_CAP).map(row => {
    const key = row && typeof row === 'object'
      ? (Object.prototype.hasOwnProperty.call(row, field) ? field : Object.keys(row).find(k => k.toLowerCase() === field.toLowerCase()))
      : undefined;
    const countKey = row && typeof row === 'object' ? Object.keys(row).find(k => k.toLowerCase() === '__count') : undefined;
    return { value: asFilterValue(key ? row[key] : null), count: Number(countKey ? row[countKey] : 0) || 0 };
  });
  // NULL and '' come back as two groups; the list shows them as one entry.
  return { values: countMerge(values), capped: list.length > VALUES_CAP };
};

const countMerge = (values: ValueCount[]): ValueCount[] => {
  const out: ValueCount[] = [];
  const byKey = new Map<string, ValueCount>();
  for (const v of values) {
    const key = valueKey(v.value);
    const known = key === EMPTY_KEY ? undefined : byKey.get(key);
    if (known) known.count += v.count;
    else { const copy = { ...v }; if (key !== EMPTY_KEY) byKey.set(key, copy); out.push(copy); }
  }
  return out;
};

// ------------------------------------------------------------ which filter a column gets

/** Does the column carry a mapping (local or list)? */
export const hasMapping = (config: Partial<ColumnConfig> | undefined): boolean =>
  !!config && ((Array.isArray(config.valueMappings) && config.valueMappings.length > 0)
    || !!String(config.mappingListId ?? '').trim());

/** Renderers whose cells are categories by nature: badge, country flag, tenant. */
const CATEGORY_RENDERERS = new Set(['badge', 'flag', 'country', 'tenant', 'mapping', 'mapping-list']);

/**
 * Is a column a list of recurring values, judged on the rows the tile holds? Recurring means: few distinct
 * values (≤ {@link AUTO_VALUES_MAX}) AND each value appears on average at least twice.
 */
export const recurringColumns = (rows: any[], fields: string[]): Set<string> => {
  const out = new Set<string>();
  if (!Array.isArray(rows) || rows.length < 2) return out;
  for (const field of fields) {
    const seen = new Set<string>();
    let present = 0;
    let tooMany = false;
    for (const row of rows) {
      const value = row?.[field];
      if (value !== null && typeof value === 'object') { tooMany = true; break; }
      if (isEmpty(value)) continue;
      present += 1;
      seen.add(valueKey(value));
      if (seen.size > AUTO_VALUES_MAX) { tooMany = true; break; }
    }
    if (!tooMany && seen.size > 0 && present >= 2 * seen.size) out.add(field);
  }
  return out;
};

/** The filter of a column. An explicit choice in the column settings wins. */
export const chooseFilter = (
  config: Partial<ColumnConfig> | undefined,
  columnType: string,
  recurring: boolean
): 'values' | 'text' | 'number' | 'date' | 'boolean' => {
  const explicit = (config as any)?.filterKind as FilterKind | undefined;
  if (explicit && explicit !== 'auto' && FILTER_KINDS.includes(explicit)) return explicit as any;
  const type = String(columnType || 'string').toLowerCase();
  if (type === 'date' || type === 'datetime' || type === 'timestamp') return 'date';
  if (type === 'boolean') return 'boolean';
  if (!config?.multiValueSeparator) {
    if (hasMapping(config)) return 'values';
    if (config?.useCustomRenderer && CATEGORY_RENDERERS.has(String(config.useCustomRenderer))) return 'values';
    if (recurring) return 'values';
  }
  return type === 'number' ? 'number' : 'text';
};

/** Mapping entries of a column config (local ones as MappingLike). */
export const localMappings = (config: Partial<ColumnConfig> | undefined): ValueMapping[] =>
  Array.isArray(config?.valueMappings) ? (config!.valueMappings as ValueMapping[]) : [];
