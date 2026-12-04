/**
 * Cell template and multi-valued cells (pure logic).
 * Covers the cases a display format has to handle: country, currency, code
 * lists and free notes.
 */
import {
  applyDisplayFormat,
  buildDisplayFormatContext,
  splitMultiValue,
  DISPLAY_FORMAT_PLACEHOLDERS
} from '../shared/displayFormat';

describe('applyDisplayFormat', () => {
  const context = buildDisplayFormatContext('250', {
    sourceValue: '250',
    displayValue: 'FR',
    textValue: 'France'
  });

  test('Category code: number and resolved text', () => {
    const category = buildDisplayFormatContext('5999', {
      sourceValue: '5999',
      displayValue: 'Miscellaneous And Specialty Retail Shops'
    });
    expect(applyDisplayFormat('${sourceValue} | ${displayValue}', category))
      .toBe('5999 | Miscellaneous And Specialty Retail Shops');
  });

  test('currency: code, name and numeric code', () => {
    const currency = buildDisplayFormatContext('978', {
      sourceValue: '978',
      displayValue: 'EUR',
      textValue: 'Euro'
    });
    expect(applyDisplayFormat('${displayValue} | ${textValue} (${sourceValue})', currency))
      .toBe('EUR | Euro (978)');
  });

  test('country: name, numeric code and alpha-2', () => {
    expect(applyDisplayFormat('${textValue} (${sourceValue}, ${displayValue})', context))
      .toBe('France (250, FR)');
  });

  test('unknown placeholders stay instead of vanishing silently', () => {
    expect(applyDisplayFormat('${displayValue} / ${alpha3}', context)).toBe('FR / ${alpha3}');
  });

  test('a template without placeholders stays unchanged', () => {
    expect(applyDisplayFormat('n/a', context)).toBe('n/a');
  });

  test('only the fields from mapping_items are placeholders', () => {
    expect(DISPLAY_FORMAT_PLACEHOLDERS.map((p) => p.key)).toEqual([
      'sourceValue',
      'displayValue',
      'textValue',
      'sourceValues'
    ]);
  });
});

describe('buildDisplayFormatContext', () => {
  test('without a match displayValue/textValue fall back to the raw value', () => {
    const ctx = buildDisplayFormatContext('1001');
    expect(ctx).toEqual({
      sourceValue: '1001',
      displayValue: '1001',
      textValue: '1001',
      sourceValues: '1001'
    });
  });

  test('textValue falls back to displayValue', () => {
    const ctx = buildDisplayFormatContext('1', { displayValue: 'Blocklist' });
    expect(ctx.textValue).toBe('Blocklist');
  });

  test('several source values are combined', () => {
    const ctx = buildDisplayFormatContext('01', {
      sourceValues: ['01', '02'],
      displayValue: 'Shipping'
    });
    expect(ctx.sourceValues).toBe('01, 02');
  });
});

describe('splitMultiValue', () => {
  test('splits notes at the separator', () => {
    expect(splitMultiValue('Rule A: strict check | Many IPs for account | New customer', ' | '))
      .toEqual(['Rule A: strict check', 'Many IPs for account', 'New customer']);
  });

  test('without a separator the value stays one unit', () => {
    expect(splitMultiValue('a | b')).toEqual(['a | b']);
    expect(splitMultiValue('a | b', '')).toEqual(['a | b']);
  });

  test('empty parts do not produce blank lines', () => {
    expect(splitMultiValue('a | | b |', '|')).toEqual(['a', 'b']);
  });

  test('a value without a separator stays one entry', () => {
    expect(splitMultiValue('New customer', ' | ')).toEqual(['New customer']);
  });
});
