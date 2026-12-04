/**
 * The columns a query returns, used by the static page check to verify link parameter fields.
 * Not an SQL parser: it reads the select list and reports `complete: false` when unsure, so no false finding is raised.
 */

/** The result: the columns certainly returned, and how certain the list is. */
export interface SelectColumns {
  /** Column names, throughout in lower case (SQL does not distinguish here). */
  columns: Set<string>;
  /**
   * Whether the list is complete: `false` means the query may return more (e.g. SELECT *, unnamed expressions).
   * A missing column may only become a finding when this is `true`.
   */
  complete: boolean;
}

/** Words that at the end of an expression are not a column name. */
const NOT_A_NAME = new Set([
  'end', 'null', 'true', 'false', 'asc', 'desc', 'distinct', 'else', 'then',
  'and', 'or', 'not', 'is', 'in', 'like', 'between'
]);

/** A name as SQL writes it - with or without quotes. */
const NAME = '"?[A-Za-z_][A-Za-z0-9_$]*"?';

/** `... AS name` at the end of a select entry. */
const WITH_AS = new RegExp(`\\bas\\s+(${NAME})\\s*$`, 'i');

/** A plain column reference: `col`, `t.col`, `schema.t.col`. */
const PLAIN_REF = new RegExp(`^${NAME}(\\s*\\.\\s*${NAME})*$`);

/** A column reference with a trailing name and no `AS`: `t.COL ALIAS`. */
const REF_WITH_NAME = new RegExp(`^${NAME}(\\s*\\.\\s*${NAME})*\\s+(${NAME})$`);

/**
 * Blanks out comments and string literals without changing the length, so index-based depth tracking still works.
 * A comma inside a comment or a literal must not split the select list.
 */
export const withoutCommentsAndLiterals = (sql: string): string => {
  const chars = sql.split('');
  const len = chars.length;
  let i = 0;
  while (i < len) {
    const a = sql[i];
    const b = sql[i + 1];
    if (a === '-' && b === '-') {
      while (i < len && sql[i] !== '\n') chars[i++] = ' ';
      continue;
    }
    if (a === '/' && b === '*') {
      chars[i++] = ' ';
      chars[i++] = ' ';
      while (i < len && !(sql[i] === '*' && sql[i + 1] === '/')) chars[i++] = ' ';
      if (i < len) {
        chars[i++] = ' ';
        chars[i++] = ' ';
      }
      continue;
    }
    if (a === "'") {
      chars[i++] = ' ';
      while (i < len) {
        if (sql[i] === "'") {
          // A doubled apostrophe is a character IN the string, not its end.
          if (sql[i + 1] === "'") {
            chars[i++] = ' ';
            chars[i++] = ' ';
            continue;
          }
          chars[i++] = ' ';
          break;
        }
        chars[i++] = ' ';
      }
      continue;
    }
    i++;
  }
  return chars.join('');
};

/** Parenthesis depth at every position of the text. */
const depths = (text: string): number[] => {
  const t: number[] = new Array(text.length);
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ')') depth--;
    t[i] = depth;
    if (text[i] === '(') depth++;
  }
  return t;
};

/** First occurrence of a keyword at exactly this parenthesis depth. */
const keywordAt = (
  text: string,
  depth: number[],
  word: string,
  from: number,
  atDepth: number
): number => {
  const pattern = new RegExp(`\\b${word}\\b`, 'gi');
  pattern.lastIndex = from;
  let matches: RegExpExecArray | null;
  while ((matches = pattern.exec(text)) !== null) {
    if (depth[matches.index] === atDepth) return matches.index;
  }
  return -1;
};

/** Splits the select list at the commas of its own parenthesis depth. */
const splitOnCommas = (list: string): string[] => {
  const depth = depths(list);
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i] === ',' && depth[i] === 0) {
      parts.push(list.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(list.slice(start));
  return parts.map(s => s.trim()).filter(s => s.length > 0);
};

/** Quotes removed, lower-cased - that is how it is compared. */
const plain = (name: string): string =>
  name.trim().replace(/^"|"$/g, '').trim().toLowerCase();

/**
 * The name under which a select-list entry lands in the result - or `null` when
 * it cannot be determined.
 */
const nameOf = (entry: string): string | null => {
  const raw = entry.replace(/^\s*distinct\s+/i, '').trim();

  const asMatch = raw.match(WITH_AS);
  if (asMatch) return plain(asMatch[1]);

  // A cast does not change the name: t.SCORE::INT is called "score".
  const withoutCast = raw.replace(/(\s*::\s*[A-Za-z_][A-Za-z0-9_ ]*(\[\])?)+\s*$/g, '').trim();

  if (PLAIN_REF.test(withoutCast)) {
    const parts = withoutCast.split('.');
    return plain(parts[parts.length - 1]);
  }

  const refMatch = withoutCast.match(REF_WITH_NAME);
  if (refMatch) {
    const last = plain(refMatch[2]);
    // "CASE ... END" ends on a keyword, not on a name.
    if (!NOT_A_NAME.has(last)) return last;
  }

  return null;
};

/** The parenthesis opening at `from` (a `(`), and its counterpart. */
const toClosingParen = (text: string, from: number): number => {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
};

/** How deep the recursion into subqueries goes. */
const MAX_DEPTH = 5;

const read = (sql: string, depthLeft: number): SelectColumns => {
  const empty: SelectColumns = { columns: new Set<string>(), complete: false };
  if (depthLeft <= 0) return empty;

  const text = withoutCommentsAndLiterals(sql);
  const depth = depths(text);

  // Common table expressions (WITH ...) are not read: the select list sits in
  // several places there. Better "I do not know".
  if (/^\s*with\b/i.test(text)) return empty;

  const select = keywordAt(text, depth, 'select', 0, 0);
  if (select < 0) return empty;
  const from = keywordAt(text, depth, 'from', select + 6, 0);
  // Without a FROM there is no subquery a `*` could come from - the list then
  // runs to the end (e.g. "SELECT 1").
  const listEnd = from < 0 ? text.length : from;

  const columns = new Set<string>();
  let complete = true;

  for (const entry of splitOnCommas(text.slice(select + 6, listEnd))) {
    if (entry === '*') {
      // A `*` takes over the source's columns. If a subquery in parentheses
      // stands there, the list can be read off it - the common shape
      // "SELECT * FROM ( SELECT col, ... ) t".
      const afterFrom = from < 0 ? -1 : text.slice(from + 4).search(/\S/);
      const paren = afterFrom < 0 ? -1 : from + 4 + afterFrom;
      if (paren >= 0 && text[paren] === '(') {
        const close = toClosingParen(text, paren);
        if (close > paren) {
          const inner = read(sql.slice(paren + 1, close), depthLeft - 1);
          inner.columns.forEach(s => columns.add(s));
          if (!inner.complete) complete = false;
          continue;
        }
      }
      // `SELECT * FROM t`: which columns the table has is not in the layout.
      // That is the most common reason for "not complete".
      complete = false;
      continue;
    }
    if (/\.\s*\*$/.test(entry)) {
      // t.* - the same problem, only limited to one source.
      complete = false;
      continue;
    }
    const name = nameOf(entry);
    if (name === null) {
      // An expression without a recognisable name. The database gives it one
      // (e.g. "coalesce"), we do not know it - so not complete.
      complete = false;
      continue;
    }
    columns.add(name);
  }

  return { columns, complete };
};

/**
 * The columns this query returns.
 *
 * @param sql the statement as it stands in the layout (placeholders do no harm)
 */
export const columnsOf = (sql: string | null | undefined): SelectColumns => {
  if (!sql || typeof sql !== 'string' || sql.trim() === '') {
    return { columns: new Set<string>(), complete: false };
  }
  return read(sql, MAX_DEPTH);
};

/**
 * Combines several queries into the columns that can occur on a page.
 * One unreadable query makes the whole view incomplete, since the selection may come from any grid tile.
 */
export const columnsOfAll = (sqls: (string | null | undefined)[]): SelectColumns => {
  const columns = new Set<string>();
  let complete = sqls.length > 0;
  for (const sql of sqls) {
    const view = columnsOf(sql);
    view.columns.forEach(s => columns.add(s));
    if (!view.complete) complete = false;
  }
  return { columns, complete };
};
