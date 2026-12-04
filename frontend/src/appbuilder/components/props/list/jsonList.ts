/**
 * Reading and writing the JSON lists that widget settings store as text
 * (options, tabs, thresholds, record fields ...). Lossless: a row keeps every
 * key the editor does not know, and the text keeps its style - a list that was
 * saved pretty-printed is written pretty-printed again, a compact one compact.
 */

export type JsonRow = Record<string, any>;

export interface ParsedList {
  rows: JsonRow[];
  /** The stored text is not a JSON array of objects: only the raw editor may touch it. */
  invalid: boolean;
}

/** Rows that stand for a plain value in the stored list ("a" shown as { value: "a" }). */
const primitiveOf = new WeakMap<JsonRow, unknown>();

/**
 * @param primitiveKey lists may hold plain values next to objects (["a", {"value": "b"}]);
 *   with a key they are shown as rows { [key]: value } and written back unchanged
 *   unless that row is edited.
 */
export function parseJsonList(value: unknown, primitiveKey?: string): ParsedList {
  try {
    const items = typeof value === 'string' ? JSON.parse(value.trim() ? value : '[]') : (value ?? []);
    if (!Array.isArray(items)) return { rows: [], invalid: true };
    const rows: JsonRow[] = [];
    for (const item of items) {
      if (item && typeof item === 'object' && !Array.isArray(item)) rows.push(item);
      else if (primitiveKey && (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean')) {
        const row = { [primitiveKey]: item };
        primitiveOf.set(row, item);
        rows.push(row);
      } else return { rows: [], invalid: true };
    }
    return { rows, invalid: false };
  } catch {
    return { rows: [], invalid: true };
  }
}

/** Serialises rows in the style of the stored text (indented when it was indented). */
export function serializeJsonList(rows: JsonRow[], previous: unknown): string {
  rows = rows.map(row => primitiveOf.has(row) ? primitiveOf.get(row) : row) as JsonRow[];
  const indented = typeof previous === 'string' ? /\n\s/.test(previous) : false;
  return indented ? JSON.stringify(rows, null, 2) : JSON.stringify(rows);
}

/** The text the raw editor shows for a stored value. */
export function rawText(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value ?? [], null, 2);
}

export const moveRow = (rows: JsonRow[], index: number, offset: number): JsonRow[] => {
  const target = index + offset;
  if (target < 0 || target >= rows.length) return rows;
  const next = [...rows];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};
