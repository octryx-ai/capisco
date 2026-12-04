import { describe, expect, it } from 'vitest';
import { dottedWallClock, formatGridDatePattern, localeDatePattern, validDisplayTimeZone } from '../dateFormat';
import { inheritFormat, validFormatProfiles } from '../formatProfiles';
const pattern = 'dd.MM.yyyy HH:mm:ss';

describe('explicit timestamp display zones preserve source semantics', () => {
  it('converts the same summer/winter instant and names the actual selected zone', () => {
    expect(formatGridDatePattern('2026-07-01T12:30:45Z', pattern, 'Europe/Paris')).toBe('01.07.2026 14:30:45 Europe/Paris');
    expect(formatGridDatePattern('2026-07-01T14:30:45+02:00', pattern, 'Europe/Paris')).toBe('01.07.2026 14:30:45 Europe/Paris');
    expect(formatGridDatePattern('2026-01-01T12:30:45Z', pattern, 'Europe/Paris')).toBe('01.01.2026 13:30:45 Europe/Paris');
    expect(formatGridDatePattern('2026-07-01T14:30:45+02:00', pattern, 'UTC')).toBe('01.07.2026 12:30:45 UTC');
    expect(formatGridDatePattern('2026-07-01T00:00:00Z', pattern, 'UTC')).toBe('01.07.2026 00:00:00 UTC');
  });
  it('does not turn naive wall-clock or date-only source values into confirmed instants', () => {
    expect(formatGridDatePattern('2026-07-01T12:30:45', pattern, 'Europe/Paris')).toBe('01.07.2026 12:30:45');
    expect(formatGridDatePattern('2026-03-29 02:30:00', pattern, 'Europe/Paris')).toBe('29.03.2026 02:30:00');
    expect(formatGridDatePattern('2026-07-01', 'dd.MM.yyyy', 'America/New_York')).toBe('01.07.2026');
    const raw = '2026-02-30T12:30:00Z';
    expect(formatGridDatePattern(raw, pattern, 'UTC')).toBe(raw);
  });
  it('preserves the established UTC decomposition of numeric wall-clock encodings', () => {
    const value = Date.UTC(2026, 6, 1, 12, 30, 45);
    for (const zone of [undefined, '', 'UTC', 'Europe/Paris', 'America/New_York']) {
      expect(formatGridDatePattern(value, pattern, zone)).toBe('01.07.2026 12:30:45');
      expect(formatGridDatePattern(String(value), pattern, zone)).toBe('01.07.2026 12:30:45');
    }
  });
  it('keeps unset rendering and invalid source values unchanged', () => {
    expect(formatGridDatePattern('2026-07-01T12:30:45', pattern)).toBe('01.07.2026 12:30:45');
    expect(formatGridDatePattern('not a date', pattern, 'UTC')).toBe('not a date');
    expect(formatGridDatePattern('2026-07-01T12:30:45Z', pattern, 'not/a-zone')).toBe('2026-07-01T12:30:45Z');
    const date = new Date('2026-07-01T12:30:45Z');
    expect(formatGridDatePattern(date, pattern, 'UTC')).toBe('01.07.2026 12:30:45 UTC');
  });
  it('validates shared zones and preserves explicit local overrides, including existing display', () => {
    expect(validDisplayTimeZone('UTC')).toBe(true);
    expect(validDisplayTimeZone('Europe/Paris')).toBe(true);
    expect(validDisplayTimeZone('invalid')).toBe(false);
    expect(validDisplayTimeZone(123)).toBe(false);
    const profiles = validFormatProfiles({
      at: { format: 'timestamp', timeZone: ' Europe/Paris ' },
      bad: { format: 'timestamp', timeZone: 'invalid' },
      legacy: { format: 'timestamp' }
    });
    expect(profiles.at.timeZone).toBe('Europe/Paris');
    expect(profiles.bad.timeZone).toBeUndefined();
    expect(profiles.legacy.timeZone).toBeUndefined();
    expect(inheritFormat({ formatProfileId: 'at' }, profiles).timeZone).toBe('Europe/Paris');
    expect(inheritFormat({ formatProfileId: 'at', timeZone: 'UTC' }, profiles).timeZone).toBe('UTC');
    expect(inheritFormat({ formatProfileId: 'at', timeZone: '' }, profiles).timeZone).toBe('');
  });
  it('reads dotted text in the order of the UI locale and leaves other non-ISO text unchanged', () => {
    // The English UI writes dates day first, so 03.11.2026 is 3 November.
    expect(formatGridDatePattern('03.11.2026', 'dd.MM.yyyy')).toBe('03.11.2026');
    expect(formatGridDatePattern('03.11.2026', 'yyyy-MM-dd')).toBe('2026-11-03');
    expect(formatGridDatePattern('3.11.2026 14:05', pattern)).toBe('03.11.2026 14:05:00');
    expect(formatGridDatePattern('03.11.2026 14:05:09', pattern, 'Europe/Paris')).toBe('03.11.2026 14:05:09');
    expect(formatGridDatePattern('31.02.2026', 'dd.MM.yyyy')).toBe('31.02.2026');
    expect(formatGridDatePattern('11/03/2026', 'dd.MM.yyyy')).toBe('11/03/2026');
    expect(formatGridDatePattern('Nov 3, 2026', 'dd.MM.yyyy')).toBe('Nov 3, 2026');
  });
});

describe('dottedWallClock', () => {
  it('follows the date order of the given locale', () => {
    expect(dottedWallClock('03.11.2026', 'de-DE')).toMatchObject({ j: 2026, M: 11, t: 3 });
    expect(dottedWallClock('03.11.2026', 'en-US')).toMatchObject({ j: 2026, M: 3, t: 11 });
    expect(dottedWallClock('13.11.2026', 'en-US')).toBeNull();
    expect(dottedWallClock('2026-11-03', 'de-DE')).toBeNull();
  });
});

describe('localeDatePattern', () => {
  it('follows the date order of the locale instead of one fixed regional pattern', () => {
    expect(localeDatePattern('date', 'en-US')).toBe('MM/dd/yyyy');
    expect(localeDatePattern('date', 'en-GB')).toBe('dd/MM/yyyy');
    expect(localeDatePattern('timestamp', 'ja-JP')).toBe('yyyy/MM/dd HH:mm:ss');
    expect(formatGridDatePattern('2026-07-01T12:30:00', localeDatePattern('datetime', 'en-US'))).toBe('07/01/2026, 12:30');
  });
});
