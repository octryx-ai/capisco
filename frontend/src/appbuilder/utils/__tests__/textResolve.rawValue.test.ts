import { resolveI18n } from '../textResolve';

// A text whose whole content is one binding ({{ query.data[0]?.cancellations }}) receives the raw value.
test('raw binding values become text instead of crashing', () => {
  const t = (key: string) => `[${key}]`;
  expect(resolveI18n(12, t)).toBe('12');
  expect(resolveI18n(0, t)).toBe('0');
  expect(resolveI18n(false, t)).toBe('false');
  expect(resolveI18n({ a: 1 }, t)).toBe('');
  expect(resolveI18n(undefined, t)).toBe('');
  expect(resolveI18n('t:x.y', t)).toBe('[x.y]');
});
