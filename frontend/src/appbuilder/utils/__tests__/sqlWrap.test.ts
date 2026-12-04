import { describe, it, expect } from 'vitest';
import { wrapSql, appendToSql, withoutTrailingTerminator } from '../sqlWrap';

/**
 * These tests check the PLATFORM, not the queries of any one installation.
 * The example queries are invented; all that matters is that they end with
 * a line comment.
 */

/**
 * What is left of the SQL after Postgres drops line comments.
 * Checks the meaning (does the appended clause reach the database), not the textual form.
 */
const whatPostgresSees = (sql: string): string =>
  sql.split('\n').map(row => row.replace(/--.*$/, '')).join('\n');

describe('withoutTrailingTerminator', () => {
  it('strips whitespace and trailing semicolons', () => {
    expect(withoutTrailingTerminator('  SELECT 1 FROM t ;  ')).toBe('SELECT 1 FROM t');
    expect(withoutTrailingTerminator('SELECT 1 FROM t;;')).toBe('SELECT 1 FROM t');
  });

  it('leaves a semicolon inside a string alone', () => {
    expect(withoutTrailingTerminator("SELECT 'a;b' FROM t")).toBe("SELECT 'a;b' FROM t");
  });

  it('tolerates null and empty', () => {
    expect(withoutTrailingTerminator(null)).toBe('');
    expect(withoutTrailingTerminator(undefined)).toBe('');
    expect(withoutTrailingTerminator('   ')).toBe('');
  });
});

describe('wrapSql', () => {
  it('wraps the query with an alias', () => {
    const sql = wrapSql('SELECT a FROM t', 'base');
    expect(whatPostgresSees(sql)).toContain('SELECT a FROM t');
    expect(whatPostgresSees(sql)).toContain(') AS base');
  });

  /**
   * The core. If the base query ends with a line comment and the closing
   * bracket is on the same line, the comment swallows it - Postgres sees an
   * open bracket and fails with
   * "syntax error at end of input".
   */
  it('the closing parenthesis stays visible when the query ends in a comment', () => {
    const base = 'SELECT a FROM t   -- only the active ones';
    const visible = whatPostgresSees(wrapSql(base, 'base'));

    expect(visible).toContain(') AS base');
    // Cross-check on bracket balance: a swallowed bracket shows up here even
    // if the alias changes at some point.
    const opening = (visible.match(/\(/g) ?? []).length;
    const closing = (visible.match(/\)/g) ?? []).length;
    expect(closing).toBe(opening);
  });

  it('a semicolon of the base query does not travel into the subquery', () => {
    expect(wrapSql('SELECT a FROM t;', 'base')).not.toContain(';');
  });

  it('takes over a select list of its own', () => {
    const sql = wrapSql('SELECT a FROM t  -- note', 'z', 'COUNT(*) AS __total');
    expect(whatPostgresSees(sql)).toContain('SELECT COUNT(*) AS __total FROM (');
    expect(whatPostgresSees(sql)).toContain(') AS z');
  });
});

describe('appendToSql', () => {
  /**
   * When appending, a swallowed addition is WORSE than a syntax error:
   * "... -- note LIMIT 200" is valid SQL without any limit at all, and
   * "... -- note WHERE (tenant = 7)" is valid SQL without a tenant filter.
   * Nothing fails, nobody notices.
   */
  it('the clause reaches the database even when the query ends in a comment', () => {
    const base = 'SELECT a FROM t   -- only the active ones';

    expect(whatPostgresSees(appendToSql(base, 'LIMIT 200'))).toContain('LIMIT 200');
    expect(whatPostgresSees(appendToSql(base, 'WHERE (tenant = 7)'))).toContain('WHERE (tenant = 7)');
  });

  it('an empty addition leaves the query unchanged', () => {
    expect(appendToSql('SELECT a FROM t', '')).toBe('SELECT a FROM t');
    expect(appendToSql('SELECT a FROM t', null)).toBe('SELECT a FROM t');
    expect(appendToSql('SELECT a FROM t', '   ')).toBe('SELECT a FROM t');
  });

  it('a semicolon does not push the clause past the end of the statement', () => {
    const sql = appendToSql('SELECT a FROM t;', 'LIMIT 5');
    expect(sql).toBe('SELECT a FROM t\nLIMIT 5');
  });

  it('several clauses keep their order', () => {
    const sql = appendToSql('SELECT a FROM t  -- note', 'WHERE a > 1\nORDER BY a\nLIMIT 5');
    const visible = whatPostgresSees(sql);
    expect(visible.indexOf('WHERE a > 1')).toBeLessThan(visible.indexOf('ORDER BY a'));
    expect(visible.indexOf('ORDER BY a')).toBeLessThan(visible.indexOf('LIMIT 5'));
  });
});
