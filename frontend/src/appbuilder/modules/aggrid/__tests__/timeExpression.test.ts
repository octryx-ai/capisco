import { toSqlExpression, toTimeRange } from '../utils/timeExpression';

/**
 * A time filter has to do the same thing on EVERY page. What prompted this: the same tile type with the
 * same field type behaved differently on two pages - on one the time filter worked, on the other it threw a
 * 500.
 */
describe('toSqlExpression', () => {
  it('puts a fixed point in time in quotes', () => {
    // Without them Postgres reads 2026-08-16T18:00:00 as a number:
    // "trailing junk after numeric literal".
    expect(toSqlExpression({ type: 'Fixed', value: '2026-08-16T18:00:00' })).toBe("'2026-08-16T18:00:00'");
  });

  it('does not quote an already quoted value twice', () => {
    expect(toSqlExpression({ type: 'Fixed', value: "'2026-08-16'" })).toBe("'2026-08-16'");
  });

  it('accepts a Date object as well', () => {
    const result = toSqlExpression({ type: 'Fixed', value: new Date('2026-08-16T18:00:00Z') });
    expect(result.startsWith("'")).toBe(true);
    expect(result.endsWith("'")).toBe(true);
  });

  it.each([undefined, null, ''])('returns NOW() for a missing point in time (%p) instead of a broken condition', value => {
    // This was the first 500: 'column "undefined" does not exist'.
    expect(toSqlExpression({ type: 'Fixed', value: value as any })).toBe('NOW()');
  });

  it('converts weeks into days - INTERVAL has no weeks', () => {
    expect(toSqlExpression({ type: 'Last', amount: 2, unit: 'weeks' })).toBe("NOW() - INTERVAL '14 days'");
  });

  it.each([
    [{ type: 'Now' }, 'NOW()'],
    [{ type: 'Today' }, 'CURRENT_DATE'],
    [{ type: 'Yesterday' }, "CURRENT_DATE - INTERVAL '1 day'"],
    [{ type: 'Tomorrow' }, "CURRENT_DATE + INTERVAL '1 day'"],
    [{ type: 'Last', amount: 6, unit: 'months' }, "NOW() - INTERVAL '6 months'"],
    [{ type: 'Next', amount: 3, unit: 'days' }, "NOW() + INTERVAL '3 days'"]
  ])('translates %p', (config, expected) => {
    expect(toSqlExpression(config as any)).toBe(expected);
  });

  it('falls back to NOW() for an unknown setting, never to undefined', () => {
    expect(toSqlExpression({ type: 'Nonsense' } as any)).toBe('NOW()');
    expect(toSqlExpression(undefined)).toBe('NOW()');
  });

  it('no branch ever puts "undefined" into the text', () => {
    const configs = [
      undefined,
      { type: 'Fixed' },
      { type: 'Last' }, // without amount and unit
      { type: 'Next', unit: 'weeks' }, // without amount
      { type: 'Unknown' }
    ];
    configs.forEach(c => expect(toSqlExpression(c as any)).not.toMatch(/undefined|null|NaN/));
  });
});

describe('toTimeRange', () => {
  it('joins both sides - the caller turns it into a BETWEEN', () => {
    // '<>' is NOT allowed: in SQL that means "not equal", not "between".
    const result = toTimeRange({ type: 'Last', amount: 6, unit: 'months' }, { type: 'Now' });
    expect(result).toContain("NOW() - INTERVAL '6 months'");
    expect(result).toContain('NOW()');
  });
});

describe('source timestamp boundaries', () => {
  afterEach(() => {
    delete (window as any).appBuilderPageParams;
  });
  it('keeps the wall clock across DST and exact milliseconds', () => {
    (window as any).appBuilderPageParams = { anchor_timestamp_utc: Date.parse('2026-03-30T08:15:30.123Z') };
    expect(toSqlExpression({ type: 'PageTimestamp', offsetDays: -7, timeZone: 'Europe/Paris' })).toBe("'2026-03-23 10:15:30.123'");
    expect(toSqlExpression({ type: 'PageTimestamp', timeZone: 'Europe/Paris' })).toBe("'2026-03-30 10:15:30.123'");
  });
  it('includes later cases on the reference day, with PostgreSQL microseconds', () => {
    (window as any).appBuilderPageParams = { anchor_timestamp_utc: 1791443520000 };
    expect(toSqlExpression({ type: 'PageTimestamp', edge: 'endOfDay' })).toBe("'2026-10-08 23:59:59.999999'");
    expect(toSqlExpression({ type: 'PageTimestamp', edge: 'startOfDay' })).toBe("'2026-10-08 00:00:00.000000'");
  });
  it.each([undefined, '', 'x', '1 OR 1=1'])('fails closed for invalid reference (%s)', anchor => {
    (window as any).appBuilderPageParams = { anchor_timestamp_utc: anchor };
    expect(toSqlExpression({ type: 'PageTimestamp' })).toBe('NULL');
  });
  it('accepts seconds and fails closed for invalid zones', () => {
    (window as any).appBuilderPageParams = { source: 1791443520 };
    expect(toSqlExpression({ type: 'PageTimestamp', parameter: 'source' })).toBe("'2026-10-08 09:12:00.000'");
    expect(toSqlExpression({ type: 'PageTimestamp', parameter: 'source', timeZone: 'invalid' })).toBe('NULL');
  });
});

test('page timestamp offset follows a configured shared filter and rejects absent or injected values', () => {
  (window as any).appBuilderPageParams = { anchor_timestamp_utc: 1791443520000 };
  (window as any).appBuilderPageFilters = { period: '30' };
  expect(toSqlExpression({ type: 'PageTimestamp', offsetDaysFilter: 'period', offsetDaysMultiplier: -1, timeZone: 'Europe/Paris' })).toBe(
    "'2026-09-08 09:12:00.000'"
  );
  for (const period of [undefined, null, '', "1');DROP TABLE x;--", 367, 2.5]) {
    (window as any).appBuilderPageFilters = { period };
    expect(toSqlExpression({ type: 'PageTimestamp', offsetDaysFilter: 'period', offsetDaysMultiplier: -1 })).toBe('NULL');
  }
  delete (window as any).appBuilderPageFilters;
});
