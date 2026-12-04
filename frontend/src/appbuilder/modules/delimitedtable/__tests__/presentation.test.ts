import { csvColumns, valueText } from '../presentation';

it('uses live shared profile defaults and explicit column overrides', () => {
  const definitions = [
    { name: 'amount', formatProfileId: 'money' },
    { name: 'id', formatProfileId: 'money', format: 'text' as const }
  ];
  const columns = csvColumns(['amount', 'id'], definitions, { money: { label: 'Amount', format: 'number', decimals: 2, numberLocale: 'en-GB' } });
  expect(columns[0]).toMatchObject({ name: 'c0', label: 'Amount', format: 'number', decimals: 2 });
  expect(valueText('1234.5', columns[0], 'en')).toBe('1,234.50');
  expect(valueText('0012', columns[1], 'en')).toBe('0012');
  const updated = csvColumns(['amount'], definitions, { money: { format: 'number', decimals: 3, numberLocale: 'en-GB' } });
  expect(valueText('0', updated[0], 'en')).toBe('0.000');
});

it('keeps large identities, nonnumeric values and missing values intact', () => {
  expect(valueText('9007199254740993', { name: 'x', format: 'number' }, 'en')).toBe('9007199254740993');
  expect(valueText('12 EUR', { name: 'x', format: 'number' }, 'en')).toBe('12 EUR');
  expect(valueText(null, { name: 'x', format: 'number' }, 'en')).toBe('');
  expect(valueText('0.004847763737842906', { name: 'x' }, 'en')).toBe('0.004847763737842906');
});

it('binds duplicate or empty headers by stable physical cN identity', () => {
  const columns = csvColumns(['value', 'value', ''], [{ name: 'c1', label: 'Second', hidden: true }], {});
  expect(columns.map(c => c.name)).toEqual(['c0', 'c1', 'c2']);
  expect(columns[1]).toMatchObject({ label: 'Second', hidden: true });
  expect(columns[2].label).toBe('3');
});

it('binds a unique currency header to its raw physical CSV column, including hidden columns', () => {
  const columns = csvColumns(
    ['amount', 'currency'],
    [
      { name: 'amount', format: 'number', numberPrecision: 'currency', currencyField: 'currency' },
      { name: 'currency', hidden: true }
    ],
    {}
  );
  expect(columns[0].currencyField).toBe('c1');
  expect(valueText('12.5', columns[0], 'en', undefined, { c0: '12.5', c1: 'KWD' })).toBe('12.500');
  expect(valueText('12.5', columns[0], 'en', undefined, { c0: '12.5', c1: 'JPY' })).toBe('13');
  const ambiguous = csvColumns(
    ['amount', 'currency', 'currency'],
    [{ name: 'amount', format: 'number', numberPrecision: 'currency', currencyField: 'currency' }],
    {}
  );
  expect(valueText('12.5', ambiguous[0], 'en', undefined, { c0: '12.5', c1: 'KWD', c2: 'JPY' })).toBe('12.5');
});

it('uses shared timestamp zones, allows component overrides and preserves naive and legacy sources', () => {
  const column = csvColumns(['created'], [{ name: 'created', formatProfileId: 'clock' }], {
    clock: { format: 'timestamp', dateFormat: 'dd.MM.yyyy HH:mm:ss', timeZone: 'Europe/Paris' }
  })[0];
  expect(valueText('2026-07-01T12:30:45Z', column, 'en')).toBe('01.07.2026 14:30:45 Europe/Paris');
  expect(valueText('2026-01-01T12:30:45Z', column, 'en')).toBe('01.01.2026 13:30:45 Europe/Paris');
  expect(valueText('2026-07-01T12:30:45Z', column, 'en', 'UTC')).toBe('01.07.2026 12:30:45 UTC');
  expect(valueText('2026-03-29 02:30:00', column, 'en', 'UTC')).toBe('29.03.2026 02:30:00');
  expect(valueText(String(Date.UTC(2026, 6, 1, 12, 30, 45)), column, 'en')).toBe('01.07.2026 12:30:45');
  const old = { name: 'created', format: 'timestamp' as const };
  expect(valueText('2026-07-01T12:30:45Z', old, 'en', 'UTC')).toBe('01 Jul 2026, 12:30');
});
