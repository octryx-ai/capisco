/**
 * Translating the filter model - made-up models in, the expected condition and its parameters out. What is
 * tested is the PLATFORM, not the data of any one installation: no backend, no page, no database.
 */
import { describe, it, expect } from 'vitest';
import { toSqlFilter, toOrderBy } from '../utils/filterModel';

/** Column types of the made-up tile. */
const types: Record<string, string> = {
  name: 'string',
  amount: 'number',
  booking_date: 'date',
  created_at: 'timestamp',
  active: 'boolean'
};
const typeOf = (field: string) => types[field] ?? 'string';

const translate = (model: Record<string, any>) => toSqlFilter(model, typeOf);

describe('text columns', () => {
  it('contains: ILIKE with percent signs around the parameter', () => {
    const { sql, parameter, translated, unresolved } = translate({
      name: { filterType: 'text', type: 'contains', filter: 'meier' }
    });
    expect(sql).toBe(`(CAST("name" AS TEXT) ILIKE ('%' || ? || '%'))`);
    expect(parameter).toEqual(['meier']);
    expect(translated).toEqual(['name']);
    expect(unresolved).toEqual([]);
  });

  it('equals: compares without regard to upper or lower case', () => {
    const { sql, parameter } = translate({
      name: { filterType: 'text', type: 'equals', filter: 'Smith' }
    });
    expect(sql).toBe(`(LOWER(CAST("name" AS TEXT)) = LOWER(?))`);
    expect(parameter).toEqual(['Smith']);
  });

  it('starts with / ends with put the percent sign on one side only', () => {
    expect(translate({ name: { filterType: 'text', type: 'startsWith', filter: 'ab' } }).sql).toContain(`ILIKE (? || '%')`);
    expect(translate({ name: { filterType: 'text', type: 'endsWith', filter: 'ab' } }).sql).toContain(`ILIKE ('%' || ?)`);
  });

  /**
   * AG Grid lets empty cells through for "not contains" and "not equal"
   * (TextFilterHandler.evaluateNullValue). Without the NULL branch the same
   * tile suddenly showed less after the checkbox was ticked.
   */
  it('not contains / not equals let empty cells through', () => {
    expect(translate({ name: { filterType: 'text', type: 'notContains', filter: 'x' } }).sql).toBe(
      `(("name" IS NULL OR CAST("name" AS TEXT) NOT ILIKE ('%' || ? || '%')))`
    );
    expect(translate({ name: { filterType: 'text', type: 'notEqual', filter: 'x' } }).sql).toBe(
      `(("name" IS NULL OR LOWER(CAST("name" AS TEXT)) <> LOWER(?)))`
    );
  });

  it('blank / not blank need no value and no parameter', () => {
    const empty = translate({ name: { filterType: 'text', type: 'blank' } });
    expect(empty.sql).toBe(`(("name" IS NULL OR BTRIM(CAST("name" AS TEXT)) = ''))`);
    expect(empty.parameter).toEqual([]);
    const full = translate({ name: { filterType: 'text', type: 'notBlank' } });
    expect(full.sql).toBe(`(("name" IS NOT NULL AND BTRIM(CAST("name" AS TEXT)) <> ''))`);
    expect(full.parameter).toEqual([]);
  });

  /**
   * A half-typed filter is no filter at all in AG Grid - so it does not
   * become a condition here either, and the column does not count as
   * unresolved.
   */
  it('without search text no condition is built', () => {
    const { sql, translated, unresolved } = translate({
      name: { filterType: 'text', type: 'contains', filter: '' }
    });
    expect(sql).toBe('');
    expect(translated).toEqual([]);
    expect(unresolved).toEqual(['name']);
  });
});

describe('number columns', () => {
  it('translates every comparison', () => {
    const comparisons: Array<[string, string]> = [
      ['equals', '='],
      ['notEqual', '<>'],
      ['greaterThan', '>'],
      ['greaterThanOrEqual', '>='],
      ['lessThan', '<'],
      ['lessThanOrEqual', '<=']
    ];
    for (const [kind, chars] of comparisons) {
      const { sql, parameter } = translate({
        amount: { filterType: 'number', type: kind, filter: 42 }
      });
      expect(sql).toBe(`("amount" ${chars} ?)`);
      expect(parameter).toEqual([42]);
    }
  });

  /**
   * "Between" is EXCLUSIVE in AG Grid without inRangeInclusive. That is
   * surprising - but reproducing today's behaviour matters more than changing
   * it in passing.
   */
  it('in range is exclusive, as in AG Grid', () => {
    const { sql, parameter } = translate({
      amount: { filterType: 'number', type: 'inRange', filter: 10, filterTo: 20 }
    });
    expect(sql).toBe(`(("amount" > ? AND "amount" < ?))`);
    expect(parameter).toEqual([10, 20]);
  });

  it('a number arrives in the parameter as a number, not as text', () => {
    const { parameter } = translate({
      amount: { filterType: 'number', type: 'equals', filter: '42' }
    });
    expect(parameter).toEqual([42]);
    expect(typeof parameter[0]).toBe('number');
  });

  it('an unusable number yields no condition and reports the column', () => {
    const { sql, unresolved } = translate({
      amount: { filterType: 'number', type: 'equals', filter: 'not a number' }
    });
    expect(sql).toBe('');
    expect(unresolved).toEqual(['amount']);
  });
});

describe('date columns', () => {
  /**
   * For `date` the tile's comparator throws away the cell's time - "date =
   * the 12th" matches the whole day. Hence a half-open interval and not `=`.
   */
  it('date: equals becomes a whole calendar day', () => {
    const { sql, parameter } = translate({
      booking_date: { filterType: 'date', type: 'equals', dateFrom: '2026-08-12 00:00:00' }
    });
    expect(sql).toBe(`(("booking_date" >= CAST(? AS timestamp) AND "booking_date" < CAST(? AS timestamp)))`);
    expect(parameter).toEqual(['2026-08-12 00:00:00', '2026-08-13 00:00:00']);
  });

  it('date: greater than starts only on the next day', () => {
    const { parameter } = translate({
      booking_date: { filterType: 'date', type: 'greaterThan', dateFrom: '2026-08-12 00:00:00' }
    });
    expect(parameter).toEqual(['2026-08-13 00:00:00']);
  });

  it('date: less than or equal reaches to the start of the next day', () => {
    const { sql, parameter } = translate({
      booking_date: { filterType: 'date', type: 'lessThanOrEqual', dateFrom: '2026-08-12 00:00:00' }
    });
    expect(sql).toBe(`("booking_date" < CAST(? AS timestamp))`);
    expect(parameter).toEqual(['2026-08-13 00:00:00']);
  });

  it('date: month end and year change carry over correctly', () => {
    expect(
      translate({
        booking_date: { filterType: 'date', type: 'equals', dateFrom: '2026-02-28 00:00:00' }
      }).parameter
    ).toEqual(['2026-02-28 00:00:00', '2026-03-01 00:00:00']);
    expect(
      translate({
        booking_date: { filterType: 'date', type: 'equals', dateFrom: '2026-12-31 00:00:00' }
      }).parameter
    ).toEqual(['2026-12-31 00:00:00', '2027-01-01 00:00:00']);
  });

  /**
   * `timestamp` columns get `includeTime` and no comparator of their own in
   * useTableColumns - so AG Grid compares the full instant there.
   */
  it('timestamp: compares to the second, not to the day', () => {
    const { sql, parameter } = translate({
      created_at: { filterType: 'date', type: 'greaterThan', dateFrom: '2026-08-12 14:30:00' }
    });
    expect(sql).toBe(`("created_at" > CAST(? AS timestamp))`);
    expect(parameter).toEqual(['2026-08-12 14:30:00']);
  });

  it('an unreadable date yields no condition and reports the column', () => {
    const { sql, unresolved } = translate({
      booking_date: { filterType: 'date', type: 'equals', dateFrom: 'yesterday' }
    });
    expect(sql).toBe('');
    expect(unresolved).toEqual(['booking_date']);
  });
});

describe('set filter', () => {
  it('compares as TEXT ignoring case, because that is how AG Grid keeps its ticks', () => {
    const { sql, parameter } = translate({
      active: { filterType: 'set', values: ['TRUE', 1] }
    });
    expect(sql).toBe(`((LOWER(CAST("active" AS TEXT)) IN (?, ?)))`);
    expect(parameter).toEqual(['true', '1']);
  });

  it('a list of nothing but numbers compares as numbers', () => {
    const { sql, parameter } = translate({ zone: { filterType: 'set', values: [1, 2.5, null] } });
    expect(sql).toBe(`(("zone" IN (?, ?) OR "zone" IS NULL))`);
    expect(parameter).toEqual([1, 2.5]);
  });

  it('a tick on "blank" becomes IS NULL', () => {
    const { sql, parameter } = translate({
      active: { filterType: 'set', values: ['true', null] }
    });
    expect(sql).toBe(`((LOWER(CAST("active" AS TEXT)) IN (?) OR "active" IS NULL))`);
    expect(parameter).toEqual(['true']);
  });

  /** No checkbox ticked means, in AG Grid: show nothing. Not: show everything. */
  it('no tick shows nothing', () => {
    expect(translate({ active: { filterType: 'set', values: [] } }).sql).toBe('(FALSE)');
  });
});

describe('multiple conditions', () => {
  it('joins two conditions of one column with OR', () => {
    const { sql, parameter } = translate({
      name: {
        filterType: 'text',
        operator: 'OR',
        conditions: [
          { filterType: 'text', type: 'startsWith', filter: 'a' },
          { filterType: 'text', type: 'startsWith', filter: 'b' }
        ]
      }
    });
    expect(sql).toBe(`((CAST("name" AS TEXT) ILIKE (? || '%') OR CAST("name" AS TEXT) ILIKE (? || '%')))`);
    expect(parameter).toEqual(['a', 'b']);
  });

  it('also understands the older shape with condition1/condition2', () => {
    const { sql, parameter } = translate({
      amount: {
        filterType: 'number',
        operator: 'AND',
        condition1: { filterType: 'number', type: 'greaterThan', filter: 1 },
        condition2: { filterType: 'number', type: 'lessThan', filter: 9 }
      }
    });
    expect(sql).toBe(`(("amount" > ? AND "amount" < ?))`);
    expect(parameter).toEqual([1, 9]);
  });

  /**
   * An OR MUST stay bracketed. Server-side the tenant condition is appended
   * with " AND (...)"; without the bracket the AND bound more tightly, and
   * "(A or B) and tenant" became "A, or else B without any tenant boundary".
   */
  it('brackets the OR so that appended conditions cannot defeat it', () => {
    const { sql } = translate({
      name: {
        filterType: 'text',
        operator: 'OR',
        conditions: [
          { filterType: 'text', type: 'equals', filter: 'a' },
          { filterType: 'text', type: 'equals', filter: 'b' }
        ]
      }
    });
    expect(sql.startsWith('((')).toBe(true);
    expect(sql.endsWith('))')).toBe(true);
    expect(`${sql} AND (tenant IN ('1'))`).toContain(`)) AND (tenant`);
  });

  it('one untranslatable part makes the whole column unresolved', () => {
    const { sql, unresolved } = translate({
      amount: {
        filterType: 'number',
        operator: 'AND',
        conditions: [
          { filterType: 'number', type: 'greaterThan', filter: 1 },
          { filterType: 'number', type: 'doesNotExist', filter: 9 }
        ]
      }
    });
    expect(sql).toBe('');
    expect(unresolved).toEqual(['amount']);
  });

  it('joins several columns with AND', () => {
    const { sql, parameter, translated } = translate({
      name: { filterType: 'text', type: 'contains', filter: 'm' },
      amount: { filterType: 'number', type: 'equals', filter: 7 }
    });
    // Fixed order (alphabetical) so that the same selection always yields the
    // same condition - it serves as the query's identity.
    expect(sql).toBe(`("amount" = ?) AND (CAST("name" AS TEXT) ILIKE ('%' || ? || '%'))`);
    expect(parameter).toEqual([7, 'm']);
    expect(translated).toEqual(['amount', 'name']);
  });
});

describe('injection attempts', () => {
  /**
   * The value comes from an input field. It must NEVER end up in the
   * statement text - whatever it contains.
   */
  const malicious = [
    "x' OR '1'='1",
    "'; DROP TABLE order_events; --",
    'x-- comment',
    'x /* comment */',
    "x'',(SELECT password FROM app_users)",
    'x\\',
    '\u0000abbruch'
  ];

  it.each(malicious)('text %j ends up in the parameter, not in the SQL', value => {
    const { sql, parameter } = translate({
      name: { filterType: 'text', type: 'equals', filter: value }
    });
    expect(sql).toBe(`(LOWER(CAST("name" AS TEXT)) = LOWER(?))`);
    expect(parameter).toEqual([value]);
    expect(sql).not.toContain('DROP');
    expect(sql).not.toContain('--');
    expect(sql).not.toContain(';');
    // The SQL contains only the quotes this file sets itself.
    expect(sql.match(/'/g) ?? []).toHaveLength(0);
  });

  it('wildcards in the search text stay ordinary characters', () => {
    const { parameter } = translate({
      name: { filterType: 'text', type: 'contains', filter: '50%_x\\y' }
    });
    // The user is searching for the character, not for "anything": all three
    // are escaped - the backslash first, otherwise one escapes one's own
    // escape characters straight away.
    expect(parameter).toEqual(['50\\%\\_x\\\\y']);
  });

  /**
   * A column name CANNOT be a parameter. So: strict checking, and whatever
   * does not pass is dropped AND reported.
   */
  const badColumns = ['name"; DROP TABLE t; --', 'name" OR "1"="1', 'table.column', '1name', 'name column', '', 'name);--'];
  it.each(badColumns)('column name %j is dropped and reported', field => {
    const { sql, translated, unresolved } = toSqlFilter({ [field]: { filterType: 'text', type: 'contains', filter: 'x' } }, typeOf);
    expect(sql).toBe('');
    expect(translated).toEqual([]);
    expect(unresolved).toEqual([field]);
  });

  it('one good and one bad column: the bad one makes itself heard', () => {
    const { sql, translated, unresolved } = toSqlFilter(
      {
        name: { filterType: 'text', type: 'contains', filter: 'x' },
        'a"b': { filterType: 'text', type: 'contains', filter: 'y' }
      },
      typeOf
    );
    expect(translated).toEqual(['name']);
    expect(unresolved).toEqual(['a"b']);
    expect(sql).not.toContain('a"b');
  });
});

describe('edge cases', () => {
  it('no model yields no condition', () => {
    expect(toSqlFilter(null).sql).toBe('');
    expect(toSqlFilter(undefined).sql).toBe('');
    expect(toSqlFilter({}).sql).toBe('');
  });

  it('an unknown filter kind is reported', () => {
    const { sql, unresolved } = translate({
      name: { filterType: 'multi', filterModels: [] }
    });
    expect(sql).toBe('');
    expect(unresolved).toEqual(['name']);
  });

  it('the number of parameters matches the number of placeholders', () => {
    const { sql, parameter } = translate({
      name: { filterType: 'text', type: 'contains', filter: 'a' },
      amount: { filterType: 'number', type: 'inRange', filter: 1, filterTo: 2 },
      booking_date: { filterType: 'date', type: 'equals', dateFrom: '2026-01-01 00:00:00' },
      active: { filterType: 'set', values: ['true', 'false'] }
    });
    expect((sql.match(/\?/g) ?? []).length).toBe(parameter.length);
    expect(parameter).toHaveLength(7);
  });
});

describe('sorting', () => {
  it('reproduces ORDER BY with the null ordering of AG Grid', () => {
    expect(toOrderBy([{ column: 'name', direction: 'asc' }]).sql).toBe('"name" ASC NULLS FIRST');
    expect(toOrderBy([{ column: 'name', direction: 'desc' }]).sql).toBe('"name" DESC NULLS LAST');
  });

  it('several columns in the given order', () => {
    expect(
      toOrderBy([
        { column: 'a', direction: 'desc' },
        { column: 'b', direction: 'asc' }
      ]).sql
    ).toBe('"a" DESC NULLS LAST, "b" ASC NULLS FIRST');
  });

  it('no sort yields an empty clause', () => {
    expect(toOrderBy([]).sql).toBe('');
  });

  it('an invalid column name is dropped and reported', () => {
    const { sql, unresolved } = toOrderBy([
      { column: 'a"; DROP TABLE t; --', direction: 'asc' },
      { column: 'gut', direction: 'asc' }
    ]);
    expect(sql).toBe('"gut" ASC NULLS FIRST');
    expect(unresolved).toEqual(['a"; DROP TABLE t; --']);
  });
});

describe('explicit per-column SQL null ordering', () => {
  it.each(['asc', 'desc'] as const)('database mode omits only the null clause (%s)', direction => {
    expect(toOrderBy([{ column: 'time', direction }], { time: 'database' }).sql).toBe(`"time" ${direction.toUpperCase()}`);
  });
  it('first/last overrides are whitelisted and preserve multi-column precedence', () => {
    expect(
      toOrderBy(
        [
          { column: 'time', direction: 'desc' },
          { column: 'name', direction: 'asc' }
        ],
        { time: 'first', name: 'last' }
      ).sql
    ).toBe('"time" DESC NULLS FIRST, "name" ASC NULLS LAST');
  });
  it.each([undefined, 'grid', 'NULLS LAST; DROP TABLE t', false, null])('unset/invalid policies retain existing grid defaults (%s)', policy => {
    expect(
      toOrderBy(
        [
          { column: 'a', direction: 'asc' },
          { column: 'b', direction: 'desc' }
        ],
        { a: policy, b: policy }
      ).sql
    ).toBe('"a" ASC NULLS FIRST, "b" DESC NULLS LAST');
  });
  it('an override never admits unsafe identifiers', () => {
    const result = toOrderBy([{ column: 'x"; DROP TABLE t', direction: 'desc' }], { 'x"; DROP TABLE t': 'database' });
    expect(result.sql).toBe('');
    expect(result.unresolved).toHaveLength(1);
  });
});
