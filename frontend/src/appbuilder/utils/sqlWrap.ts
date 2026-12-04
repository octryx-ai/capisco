/**
 * Wraps a query as a subquery or appends a clause, always with a line break first.
 * Otherwise a trailing `-- comment` swallows what is appended, silently dropping e.g. a LIMIT or tenant filter.
 */

/**
 * Strip whitespace and trailing semicolons.
 *
 * A semicolon ends the statement: inside a subquery it is a syntax error, and
 * in front of an appended clause it pushes that clause past the end of the
 * statement.
 */
export const withoutTrailingTerminator = (sql: string | null | undefined): string =>
  // Semicolon and whitespace in any order: "... t ;\n" occurs just as much as
  // "... t;". A pattern for ";<whitespace>" alone would leave the space BEFORE
  // the semicolon standing.
  String(sql ?? '').replace(/[;\s]+$/, '').trimStart();

/**
 * Wrap the query as a subquery.
 *
 * @param base   the foreign query - it stays verbatim as it is
 * @param alias  name of the subquery; Postgres requires one
 * @param select the select list of the outer query (default: everything)
 */
export const wrapSql = (
  base: string | null | undefined,
  alias: string,
  select: string = '*'
): string => `SELECT ${select} FROM (\n${withoutTrailingTerminator(base)}\n) AS ${alias}`;

/**
 * Appends a clause (WHERE, ORDER BY, LIMIT/OFFSET) after a line break.
 * An empty addition leaves the query unchanged.
 */
export const appendToSql = (
  base: string | null | undefined,
  clause: string | null | undefined
): string => {
  const body = withoutTrailingTerminator(base);
  const trimmed = String(clause ?? '').trim();
  return trimmed ? `${body}\n${trimmed}` : body;
};
