import { currencyAmountText, validCurrencyDecimals } from '../currencyAmount';
import { inheritFormat, inheritVariable, validFormatProfiles } from '../formatProfiles';
import { formatValue } from '../../modules/contentviewtable/contentViewTablePresentation';

test.each([
  ['JPY', '145638.000', '145,638'],
  ['EUR', '145638.000', '145,638.00'],
  ['KWD', '145638.000', '145,638.000'],
  ['EUR', '0', '0.00'],
  ['JPY', '0', '0'],
  ['KWD', '-12.5', '-12.500']
])('uses native minor units for %s without scaling or adding a symbol', (currencyCode, raw, expected) => {
  expect(currencyAmountText(raw, { currencyCode }, {}, 'en-GB')).toBe(expected);
});

test('uses the native COP catalogue rather than assuming its precision across ICU releases', () => {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency: 'COP' }).resolvedOptions().maximumFractionDigits;
  const expected = new Intl.NumberFormat('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(145638);
  expect(currencyAmountText('145638.000', { currencyCode: 'COP' }, {}, 'en-GB')).toBe(expected);
});

test('an explicitly configured rule wins without changing native precision of other currencies', () => {
  const config = { currencyField: 'ccy', currencyDecimals: { COP: 2, JPY: 0, KWD: 3 } };
  expect(currencyAmountText('145638.000', config, { ccy: 'COP' }, 'en-GB')).toBe('145,638.00');
  expect(currencyAmountText('12.5', config, { ccy: 'JPY' }, 'en-GB')).toBe('13');
  expect(currencyAmountText('12.5', config, { ccy: 'EUR' }, 'en-GB')).toBe('12.50');
  expect(currencyAmountText('12.5', { currencyCode: 'CLF', currencyDecimals: { CLF: 4 } }, {}, 'en')).toBe('12.5000');
  expect(currencyAmountText('12.5', { currencyCode: 'UYW', currencyDecimals: { UYW: 4 } }, {}, 'en')).toBe('12.5000');
  expect(currencyAmountText('12.5', { currencyCode: 'JPY', currencyDecimals: Object.create({ JPY: 2 }) }, {}, 'en')).toBe('13');
  expect(validCurrencyDecimals({ COP: 2, JPY: 0, KWD: 3, EUR: 9, GBP: -1, USD: '2', invalid: 2 })).toEqual({ COP: 2, JPY: 0, KWD: 3 });
});

test('bounds saved precision maps to 200 own uppercase currency keys and keeps zero', () => {
  const source = Object.fromEntries(
    Array.from({ length: 210 }, (_, i) => [`A${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`, 0])
  );
  expect(Object.keys(validCurrencyDecimals(source))).toHaveLength(200);
  expect(validCurrencyDecimals(source).AAA).toBe(0);
  expect(validCurrencyDecimals(Object.create({ EUR: 2 }))).toEqual({});
});

test.each([undefined, null, '', 'XYZ', 'NOT-CURRENCY', 170, '170'])('keeps source text for missing or invalid code %s', code => {
  expect(currencyAmountText(' 12.500 ', { currencyField: 'ccy', currencyCode: 'EUR' }, { ccy: code }, 'en')).toBe(' 12.500 ');
});

test('field binding takes precedence and may not silently fall back to a static code', () => {
  expect(currencyAmountText('12.5', { currencyField: 'ccy', currencyCode: 'EUR' }, {}, 'en')).toBe('12.5');
  expect(currencyAmountText('12.5', { currencyField: 'ccy' }, { ccy: ' kwd ' }, 'en')).toBe('12.500');
  expect(currencyAmountText('12.5', { currencyField: '', currencyCode: 'JPY' }, {}, 'en')).toBe('13');
});

test.each(['9007199254740993', '12345678901234567890', '0000123', '12 EUR', 'NaN', 'Infinity', '', null, undefined])(
  'does not coerce identities or invalid numeric source %s',
  value => {
    expect(currencyAmountText(value, { currencyCode: 'EUR' }, {}, 'en')).toBe(value == null ? '' : value);
  }
);

test('unsafe numeric values, invalid locale and missing Intl currency catalogue preserve source', () => {
  expect(currencyAmountText(Number.MAX_SAFE_INTEGER + 1, { currencyCode: 'EUR' })).toBe(String(Number.MAX_SAFE_INTEGER + 1));
  expect(currencyAmountText('1.2500', { currencyCode: 'EUR', numberLocale: 'not a locale' })).toBe('1.2500');
  const original = Object.getOwnPropertyDescriptor(Intl, 'supportedValuesOf');
  Object.defineProperty(Intl, 'supportedValuesOf', { configurable: true, value: undefined });
  try {
    expect(currencyAmountText('1.2500', { currencyCode: 'EUR' })).toBe('1.2500');
  } finally {
    if (original) Object.defineProperty(Intl, 'supportedValuesOf', original);
  }
});

test('saved profile carries currency precision to grid, summary and detail without overriding local choices', async () => {
  const profiles = validFormatProfiles({ money: { format: 'number', numberPrecision: 'currency', currencyField: 'ccy', currencyCode: 'eur' } });
  expect(profiles.money).toMatchObject({ numberPrecision: 'currency', currencyField: 'ccy', currencyCode: 'EUR' });
  expect(inheritFormat({ formatProfileId: 'money' }, profiles, true)).toMatchObject({ type: 'number', numberPrecision: 'currency' });
  const variable = inheritVariable({ id: 'amount', name: 'amount', formatProfileId: 'money' }, profiles);
  // Formatted for the UI language (English here): KWD has three decimals.
  expect(await formatValue('12.5', variable as any, { ccy: 'KWD' })).toBe('12.500');
  expect(inheritFormat({ formatProfileId: 'money', numberPrecision: 'fixed' }, profiles).numberPrecision).toBe('fixed');
  const local = inheritVariable({ formatProfileId: 'money', formatting: { number: { numberPrecision: 'fixed', decimals: 1, locale: 'en' } } }, profiles);
  expect(await formatValue('12.5', local as any, { ccy: 'JPY' })).toBe('12.5');
});
