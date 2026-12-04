import { axisTickBySpec, formatBySpec, parseFormatSpec } from '../seriesFormat';
import { resetStableColors, stableSlot } from '../stableColors';

const old = () => 'OLD';

describe('series format texts', () => {
  it('parses the vocabulary of the chart query format hints and refuses the rest', () => {
    expect(parseFormatSpec('integer')).toEqual({ kind: 'integer' });
    expect(parseFormatSpec('decimal:2')).toEqual({ kind: 'decimal', decimals: 2 });
    expect(parseFormatSpec('currency:eur')).toEqual({ kind: 'currency', arg: 'EUR', decimals: undefined });
    expect(parseFormatSpec('currency:USD:0')).toEqual({ kind: 'currency', arg: 'USD', decimals: 0 });
    expect(parseFormatSpec('duration:ms')).toEqual({ kind: 'duration', arg: 'ms' });
    expect(parseFormatSpec('profile:amount.eur')).toEqual({ kind: 'profile', arg: 'amount.eur' });
    for (const bad of ['', '  ', 'decimal:12', 'currency:EURO', 'duration:h', 'fancy', 'integer:2', 'profile:']) {
      expect(parseFormatSpec(bad)).toBeNull();
    }
  });

  it('without a format the caller keeps its old text', () => {
    expect(formatBySpec(12.5, null, old)).toBe('OLD');
    expect(formatBySpec(12.5, parseFormatSpec('nonsense'), old)).toBe('OLD');
  });

  it('formats numbers, shares, currency and durations in the UI language digits', () => {
    expect(formatBySpec(1234.567, parseFormatSpec('integer'), old)).toBe('1,235');
    expect(formatBySpec(0.1234, parseFormatSpec('percent:1'), old)).toBe('12.3%');
    expect(formatBySpec(1234.5, parseFormatSpec('currency:EUR'), old)).toMatch(/^EUR\s1,234\.50$/);
    // Without a configured code no currency is invented: a plain amount.
    expect(parseFormatSpec('currency')).toEqual({ kind: 'currency', arg: undefined, decimals: undefined });
    expect(formatBySpec(1234.5, parseFormatSpec('currency'), old)).toBe('1,234.50');
    expect(formatBySpec(1234.5, parseFormatSpec('currency::0'), old)).toBe('1,235');
    expect(formatBySpec(850, parseFormatSpec('duration:ms'), old)).toBe('850 ms');
    expect(formatBySpec(2.5, parseFormatSpec('duration:s'), old)).toBe('2.5 s');
    expect(formatBySpec(null, parseFormatSpec('integer'), old)).toBe('-');
    // a band point
    expect(formatBySpec([1, 2.25], parseFormatSpec('decimal:1'), old)).toBe('1.0 – 2.3');
  });

  it('uses a shared format profile of the page theme', () => {
    const profiles = { amount: { format: 'number' as const, numberPrecision: 'currency' as const, currencyField: 'ccy' } };
    expect(formatBySpec(1234.5, parseFormatSpec('profile:amount'), old, { profiles, row: { ccy: 'JPY' } })).toMatch(/^1['’,]?235$/);
    // unknown profile: old text
    expect(formatBySpec(5, parseFormatSpec('profile:missing'), old, { profiles })).toBe('OLD');
  });

  it('keeps axis ticks short', () => {
    expect(axisTickBySpec(25000, parseFormatSpec('currency:EUR'))).toBe('25K');
    expect(axisTickBySpec(0.25, parseFormatSpec('percent'))).toBe('25%');
    expect(axisTickBySpec(1500, parseFormatSpec('duration:ms'))).toBe('1.5 s');
  });
});

describe('stable colours per value', () => {
  beforeEach(() => resetStableColors());
  it('gives a value the same slot in every chart of a page, independent of order', () => {
    const a = ['Acme', 'Tenant B', 'Tenant C'].map((v) => stableSlot('page:1', v, 8));
    const b = ['Tenant C', 'Acme'].map((v) => stableSlot('page:1', v, 8));
    expect(b).toEqual([a[2], a[0]]);
  });
  it('never gives two values of one page the same slot while slots are free', () => {
    const slots = Array.from({ length: 8 }, (_, i) => stableSlot('page:2', `value-${i}`, 8));
    expect(new Set(slots).size).toBe(8);
  });
  it('is deterministic across pages for a value without collisions', () => {
    expect(stableSlot('page:3', 'URGENT', 8)).toBe(stableSlot('page:4', 'URGENT', 8));
  });
});
