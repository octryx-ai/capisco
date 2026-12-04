import { describe, expect, it } from 'vitest';
import { detectColumnDataTypes } from '../shared/gridColumnDefinitions';

describe('detectColumnDataTypes', () => {
  it('treats only ISO-like text as a date; locale-formatted text stays text', () => {
    const types = detectColumnDataTypes([{
      iso_day: '2026-11-03', iso_ts: '2026-11-03T14:05:09Z', dotted: '03.11.2026', dotted_date: '3.11.2026', amount: 12,
    }]);
    expect(types.iso_day).toBe('date');
    expect(types.iso_ts).toBe('timestamp');
    expect(types.dotted).toBe('string');
    expect(types.dotted_date).toBe('string');
    expect(types.amount).toBe('number');
  });
});
