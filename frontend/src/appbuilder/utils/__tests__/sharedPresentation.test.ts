import { formatValue } from '../../modules/contentviewtable/contentViewTablePresentation';
import { inheritFormat, inheritVariable, validFormatProfiles, resolveDetailStyle } from '../formatProfiles';
import { referenceItem, referenceLabel, readableReferenceColor, mixReferenceColor } from '../referencePresentation';
import { contrastRatio } from '../contrast';
import { resolveThemeTokens } from '../theme';

test('one saved profile update reaches column, summary and detail variable without copied values', () => {
  const local = { field: 'amountorig', formatProfileId: 'amount', query: 'unchanged' };
  const next = { amount: { format: 'number' as const, decimals: 3 } };
  expect(inheritFormat(local, next)).toMatchObject({ decimals: 3, format: 'number', query: 'unchanged' });
  expect(inheritFormat(local, next, true)).toMatchObject({ decimals: 3, type: 'number' });
  expect(inheritVariable({ name: 'amountorig', formatProfileId: 'amount' }, next)).toMatchObject({
    valueType: 'number',
    formatting: { number: { decimals: 3 } }
  });
  expect(local).toEqual({ field: 'amountorig', formatProfileId: 'amount', query: 'unchanged' });
  expect(inheritFormat({ ...local, decimals: 0 }, next).decimals).toBe(0);
  expect(inheritVariable({ formatProfileId: 'amount', formatting: { number: { decimals: 0, suffix: ' EUR' } } }, next).formatting.number).toEqual({
    decimals: 0,
    suffix: ' EUR'
  });
});
test('unknown profile preserves legacy configuration; shared profiles cannot supply a query or source field', () => {
  const local = { field: 'raw', format: 'text', valueMappings: [{ sourceValue: '1', displayValue: 'Legacy' }] };
  expect(inheritFormat(local, { amount: { decimals: 2 } })).toBe(local);
  expect(
    validFormatProfiles({ amount: { format: 'number', decimals: 9, field: 'secret', query: 'SELECT', mappingListId: 'foreign', align: 'sideways' }, bad: null })
  ).toEqual({ amount: { format: 'number' } });
});
test('references resolve codes and unique labels, never guess between two equal labels', () => {
  const items = [
    { id: 1, sourceValue: '1', displayValue: 'Open', textValue: 'New', isActive: true },
    { id: 2, sourceValue: '2', displayValue: 'Open', isActive: true }
  ];
  expect(referenceItem(items, '1', 'source-or-label')?.id).toBe(1);
  expect(referenceItem(items, 'Open', 'source-or-label')).toBeUndefined();
  expect(referenceItem(items, 'new', 'source-or-label')?.id).toBe(1);
  expect(referenceItem(items, 'New', 'source')).toBeUndefined();
  expect(referenceLabel('1', items[0], 'text')).toBe('New');
  expect(referenceLabel('unknown', undefined, 'text')).toBe('unknown');
  expect(referenceLabel(0, undefined, 'source')).toBe('0');
});
test.each(['#ffffff', '#152438'])('compact reference text remains readable on %s', surface => {
  const fill = mixReferenceColor('#ff881a', surface, 0.1);
  expect(contrastRatio(readableReferenceColor('#fff000', fill), fill)).toBeGreaterThanOrEqual(4.5);
});
test('shared detail style is opt-in, invalid JSON falls back and explicit local style wins', () => {
  expect(resolveDetailStyle('{"columns":2,"fontSize":"16px"}', { fontSize: '14px', borderColor: '#dfe6ed' }, { fontSize: '12px' })).toEqual({
    columns: 2,
    fontSize: '16px',
    borderColor: '#dfe6ed'
  });
  expect(resolveDetailStyle('malformed', { fontSize: '14px' }, { fontSize: '12px' })).toEqual({ fontSize: '14px' });
  expect(
    resolveThemeTokens('workbench', {
      detailTableStyle: { fontSize: '14px', query: 'bad' } as any,
      formatProfiles: { amount: { decimals: 2 } },
      referenceFillStrength: '20'
    })
  ).toMatchObject({ detailTableStyle: { fontSize: '14px' }, referenceFillStrength: '20' });
  expect(resolveThemeTokens('workbench', { referenceFillStrength: '999', referenceIconSize: '900px' }).referenceIconSize).toBe('14px');
});

test('shared numeric notation reaches detail variables and preserves source precision', async () => {
  const profile = { amount: { format: 'number' as const, decimals: 2, numberLocale: 'fr-FR' } };
  const variable = inheritVariable({ id: 'a', name: 'amount', formatProfileId: 'amount' }, profile);
  expect(await formatValue('1234.5', variable as any, {})).toBe(
    new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(1234.5)
  );
});
