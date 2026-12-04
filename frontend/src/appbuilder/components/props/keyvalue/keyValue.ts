/**
 * Reads and writes the JSON objects widget settings store as text (value -> badge, state -> colour, ...).
 * Exact round-trip: key order (even numeric keys), value types, unknown keys and formatting style are kept; only edited entries change.
 */

export interface KeyValueEntry {
  key: string;
  value: unknown;
}

export interface ParsedObject {
  entries: KeyValueEntry[];
  /** The stored value is not a JSON object: only the raw editor may touch it. */
  invalid: boolean;
}

/**
 * The top-level keys of a JSON object text in the order they are written.
 * A small scan over strings and nesting depth; the text is known to parse.
 */
export function topLevelKeys(text: string): string[] {
  const keys: string[] = [];
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      if (depth === 1) {
        let k = j + 1;
        while (k < text.length && /\s/.test(text[k])) k++;
        if (text[k] === ':') keys.push(JSON.parse(text.slice(i, j + 1)));
      }
      i = j;
    } else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') depth--;
  }
  return [...new Set(keys)];
}

export function parseKeyValue(value: unknown): ParsedObject {
  try {
    if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return { entries: [], invalid: false };
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { entries: [], invalid: true };
    const order = typeof value === 'string' ? topLevelKeys(value) : Object.keys(parsed);
    const keys = [...order.filter(key => key in parsed), ...Object.keys(parsed).filter(key => !order.includes(key))];
    return { entries: keys.map(key => ({ key, value: parsed[key] })), invalid: false };
  } catch {
    return { entries: [], invalid: true };
  }
}

/** Whether the stored text was pretty-printed (then it is written pretty-printed again). */
const isIndented = (previous: unknown) => typeof previous === 'string' && /\n\s/.test(previous);

/** The entries as JSON text in the style of the stored value. No entries: empty text (= not set). */
export function serializeKeyValue(entries: KeyValueEntry[], previous: unknown): string {
  if (entries.length === 0) return '';
  if (!isIndented(previous)) {
    return `{${entries.map(entry => `${JSON.stringify(entry.key)}:${JSON.stringify(entry.value ?? '')}`).join(',')}}`;
  }
  const lines = entries.map(entry =>
    `  ${JSON.stringify(entry.key)}: ${JSON.stringify(entry.value ?? '', null, 2).replace(/\n/g, '\n  ')}`);
  return `{\n${lines.join(',\n')}\n}`;
}

/** The text the raw editor shows for a stored value. */
export function rawObjectText(value: unknown): string {
  if (typeof value === 'string') return value;
  return value === undefined || value === null ? '' : JSON.stringify(value, null, 2);
}

/** Problems that keep a draft from being saved: an empty key, or a key an earlier entry already has. */
export function keyProblems(entries: KeyValueEntry[]): Array<'empty' | 'duplicate' | null> {
  const seen = new Set<string>();
  return entries.map(entry => {
    if (entry.key.trim() === '') return 'empty';
    if (seen.has(entry.key)) return 'duplicate';
    seen.add(entry.key);
    return null;
  });
}
