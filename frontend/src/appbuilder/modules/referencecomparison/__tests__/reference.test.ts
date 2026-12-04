import { hasReferenceBasis } from '../index';
test('insufficient, absent, nonintegral and capped samples cannot present a reference baseline', () => {
  for (const reference_count of [null, undefined, '', 0, 1, 4, 5.5, 501, 'NaN'])
    expect(hasReferenceBasis({ reference_count }, 'reference_count', 5, 500)).toBe(false);
  expect(hasReferenceBasis({ reference_count: 5 }, 'reference_count', 5, 500)).toBe(true);
  expect(hasReferenceBasis({ reference_count: 500 }, 'reference_count', 5, 500)).toBe(true);
  expect(hasReferenceBasis(null, 'reference_count', 5)).toBe(false);
});

test('null and malformed numeric values cannot establish a comparison even with enough rows', async () => {
  const { hasComparisonValues } = await import('../index');
  for (const v of [null, undefined, '', NaN, 'unverified']) expect(hasComparisonValues({ value: v }, '["value"]')).toBe(false);
  expect(hasComparisonValues({ value: 0 }, '["value"]')).toBe(true);
  expect(hasComparisonValues({ value: 120 }, '["value"]')).toBe(true);
  expect(hasComparisonValues({ value: 120 }, 'invalid')).toBe(false);
});
