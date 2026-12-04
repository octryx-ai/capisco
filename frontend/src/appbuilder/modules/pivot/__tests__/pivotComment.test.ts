import { describe, it, expect } from 'vitest';
import { buildPivotSql, Measure, AggFn } from '../pivotModel';

/**
 * The source of a pivot table is a FOREIGN query - a named page query or the text of a tile. A substantial
 * share of configured queries contain line comments, and such a comment runs to the next line break.
 */

/** What is left of the SQL after Postgres drops the line comments. */
const whatPostgresSees = (sql: string): string =>
  sql.split('\n').map(row => row.replace(/--.*$/, '')).join('\n');

const M = (field: string, agg: AggFn): Measure => ({ field, agg });

describe('pivot over a source that ends in a line comment', () => {
  const source = 'SELECT region, amount FROM tickets   -- only the open ones';

  const build = (limit?: number) => buildPivotSql({
    rows: ['region'],
    cols: [],
    measures: [M('amount', 'sum')],
    sourceSql: source,
    limit
  });

  it('the closing bracket stays visible', () => {
    const visible = whatPostgresSees(build());

    expect(visible).toContain(') AS pivot_base');
    // Bracket balance: a swallowed bracket shows up here even if the alias
    // changes at some point.
    expect((visible.match(/\)/g) ?? []).length).toBe((visible.match(/\(/g) ?? []).length);
  });

  it('GROUP BY and ORDER BY reach the database', () => {
    const visible = whatPostgresSees(build());

    expect(visible).toContain('GROUP BY "region"');
    expect(visible).toContain('ORDER BY "region"');
  });

  /**
   * A swallowed LIMIT would be worse than a failure: the query would stay
   * valid and would run without any upper bound at all.
   */
  it('the limit reaches the database', () => {
    expect(whatPostgresSees(build(500))).toContain('LIMIT 500');
  });

  it('the source text is kept verbatim', () => {
    expect(build()).toContain(source);
  });
});
