import { describe, it, expect } from 'vitest';
import { columnsOf, columnsOfAll, withoutCommentsAndLiterals } from '../sqlColumns';

/**
 * Tests the platform with invented statements: what is read must be correct, and what cannot be read with certainty
 * must report itself as incomplete. The second matters most, since the "column never returned" finding rests on it.
 */

const names = (sql: string) => [...columnsOf(sql).columns].sort();

describe('reading the select list', () => {
  it('reads plain columns', () => {
    expect(names('SELECT eventid, status FROM tickets')).toEqual(['eventid', 'status']);
    expect(columnsOf('SELECT eventid FROM tickets').complete).toBe(true);
  });

  it('takes the last part of a table reference', () => {
    expect(names('SELECT o.CUSTOMER_ID, t.a.b FROM orders o')).toEqual(['b', 'customer_id']);
  });

  it('lower-cases everything - SQL does not distinguish here', () => {
    expect(names('SELECT EventId FROM t')).toEqual(['eventid']);
  });

  it('takes the name after AS', () => {
    expect(names('SELECT o.TENANT_ID AS CLIENTID, null as ORGNAME FROM orders o'))
      .toEqual(['clientid', 'orgname']);
  });

  it('takes the name without AS too', () => {
    expect(names('SELECT o.ORDER_NO orderid FROM orders o')).toEqual(['orderid']);
  });

  it('is not thrown off by a cast', () => {
    expect(names('SELECT o.PRIORITY_SCORE::INT FROM orders o')).toEqual(['priority_score']);
  });

  it('strips quotes', () => {
    expect(names('SELECT "Amount" AS "total" FROM t')).toEqual(['total']);
  });

  it('skips DISTINCT', () => {
    expect(names('SELECT DISTINCT eventid FROM tickets')).toEqual(['eventid']);
  });

  it('does not split at commas inside parentheses', () => {
    expect(names('SELECT COALESCE(a, b, c) AS value, eventid FROM t')).toEqual(['eventid', 'value']);
  });

  it('does not split at commas inside comments or strings', () => {
    const sql = "SELECT a, --- one, two, three\n b, 'x, y' AS c FROM t";
    expect(names(sql)).toEqual(['a', 'b', 'c']);
  });

  it('finds the FROM of the outer level, not that of a subquery', () => {
    expect(names('SELECT (SELECT max(x) FROM y) AS highest, eventid FROM tickets'))
      .toEqual(['eventid', 'highest']);
  });

  it('reads CASE expressions with AS, but not without', () => {
    expect(names("SELECT CASE WHEN a > 1 THEN 'x' ELSE 'y' END AS label FROM t")).toEqual(['label']);
    // "END" is a keyword, not a column name.
    expect(columnsOf("SELECT CASE WHEN a > 1 THEN 'x' ELSE 'y' END FROM t").complete).toBe(false);
  });
});

describe('star', () => {
  it('takes the columns from the subquery', () => {
    const view = columnsOf('SELECT * FROM ( SELECT a, b.c AS d FROM tab b ) AS t WHERE d = 1');
    expect([...view.columns].sort()).toEqual(['a', 'd']);
    expect(view.complete).toBe(true);
  });

  it('gives up when the star comes from a table', () => {
    const view = columnsOf('SELECT * FROM tickets');
    expect(view.complete).toBe(false);
  });

  it('gives up on t.*', () => {
    expect(columnsOf('SELECT t.*, eventid FROM tickets t').complete).toBe(false);
  });

  it('keeps the columns it knows for sure even when it gives up', () => {
    const view = columnsOf('SELECT t.*, eventid FROM tickets t');
    expect([...view.columns]).toEqual(['eventid']);
  });
});

describe('when it is not sure it says so', () => {
  it('on an expression without a name', () => {
    expect(columnsOf('SELECT count(*) FROM t').complete).toBe(false);
  });

  it('on a common table expression', () => {
    expect(columnsOf('WITH x AS (SELECT 1) SELECT a FROM x').complete).toBe(false);
  });

  it('on an empty input', () => {
    expect(columnsOf('').complete).toBe(false);
    expect(columnsOf(null).complete).toBe(false);
    expect(columnsOf(undefined).complete).toBe(false);
  });

  it('on text that is not a statement at all', () => {
    expect(columnsOf('Guten Tag').complete).toBe(false);
  });
});

describe('several queries together', () => {
  it('unions the columns', () => {
    const view = columnsOfAll(['SELECT a FROM x', 'SELECT b FROM y']);
    expect([...view.columns].sort()).toEqual(['a', 'b']);
    expect(view.complete).toBe(true);
  });

  it('ONE unreadable query makes the whole view incomplete', () => {
    // A page's row selection can come from any tile. If the columns of one
    // of them are unknown, nothing can be reported as missing.
    const view = columnsOfAll(['SELECT a FROM x', 'SELECT * FROM y']);
    expect(view.complete).toBe(false);
    expect([...view.columns]).toEqual(['a']);
  });

  it('is not complete without any queries', () => {
    expect(columnsOfAll([]).complete).toBe(false);
  });
});

describe('blanking out comments and strings', () => {
  it('keeps the length - the bracket depth is counted over indices', () => {
    const sql = "SELECT a /* gone */, 'text' -- gone\n FROM t";
    expect(withoutCommentsAndLiterals(sql)).toHaveLength(sql.length);
  });

  it('keeps the doubled apostrophe inside the string', () => {
    const stripped = withoutCommentsAndLiterals("SELECT 'a''b' AS x FROM t");
    expect(stripped).toContain('AS x');
    expect(stripped).not.toContain('a');
  });
});
