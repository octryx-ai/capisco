import { describe, expect, it } from 'vitest';
import { formatVersionDate } from '../versionFormat';

describe('formatVersionDate', () => {
  it('shows an en-US short date with the time', () => {
    const text = formatVersionDate('2024-03-05T14:30:00');
    expect(text).toContain('Mar 5, 2024');
    expect(text).toMatch(/02:30\sPM/);
  });

  it('accepts a Date object', () => {
    expect(formatVersionDate(new Date(2024, 0, 2, 9, 5))).toContain('Jan 2, 2024');
  });
});
