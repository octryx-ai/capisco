import { recordDate } from '../recordDate';
test.each(['2026-10-08T07:12:00Z', '2026-10-08T09:12:00+02:00', 1791443520000, 1791443520, '2026-10-08 09:12:00', '2026-10-08T09:12:00.000'])(
  'offset/epoch/JDBC %s preserves source or converted Paris time',
  value => {
    expect(recordDate(value, 'en-GB', 'Europe/Paris')).toBe('08 Oct, 09:12');
    expect(recordDate(value, 'fr-FR', 'Europe/Paris')).toContain('09:12');
  }
);
test('date text follows application locale, invalid and missing dates remain missing', () => {
  expect(recordDate('2026-03-08 09:12:00', 'en-GB', 'Europe/Paris')).toContain('Mar');
  expect(recordDate('2026-03-08 09:12:00', 'fr-FR', 'Europe/Paris')).toContain('mars');
  for (const value of [null, undefined, '', 'broken', Infinity, 1e20]) expect(recordDate(value, 'en', 'Europe/Paris')).toBe('—');
});
