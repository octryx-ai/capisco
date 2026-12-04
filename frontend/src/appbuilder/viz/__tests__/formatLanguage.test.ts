import i18next from 'i18next';
import { formatCompact, formatDateTime, formatNumber } from '../format';

beforeAll(async () => { if (!i18next.isInitialized) await i18next.init({ lng: 'en', resources: {} }); });
afterAll(async () => { await i18next.changeLanguage('en'); });

const compact = (locale: string, n: number) =>
  new Intl.NumberFormat(locale, { notation: 'compact', compactDisplay: 'short', maximumFractionDigits: 1 }).format(n);

it('compact figures, digits and dates follow the UI language through Intl (English)', async () => {
  await i18next.changeLanguage('en');
  expect(formatCompact(12_900)).toBe('12.9K');
  expect(formatCompact(1_250_000_000)).toBe('1.3B');
  expect(formatDateTime('2026-10-15T12:00:00Z', 'month')).toBe('Oct 2026');
  expect(formatDateTime('2026-10-15T12:00:00Z', 'date')).toBe('15/10/2026');
  expect(formatNumber(1284.5, 1)).toBe('1,284.5');
});

it('any other language formats in its own Intl conventions - nothing is built in', async () => {
  for (const lng of ['fr', 'de', 'ja']) {
    await i18next.changeLanguage(lng);
    expect(formatCompact(12_900)).toBe(compact(lng, 12_900));
    expect(formatCompact(1_250_000_000)).toBe(compact(lng, 1_250_000_000));
    expect(formatDateTime('2026-10-15T12:00:00Z', 'month'))
      .toBe(new Date('2026-10-15T12:00:00Z').toLocaleDateString(lng, { year: 'numeric', month: 'short' }));
  }
  await i18next.changeLanguage('fr');
  expect(formatNumber(1284.5, 1)).toBe((1284.5).toLocaleString('fr', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
});
