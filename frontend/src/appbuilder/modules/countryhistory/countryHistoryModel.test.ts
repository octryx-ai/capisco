import { countryHistory } from './countryHistoryModel';
import shapes from '../../assets/countries.json';
const config = { countryField: 'country', timeField: 'at', observationIdField: 'id', roleField: 'role' };
const row = { id: 'event-1:origin', country: 'JP', at: '2026-10-19T12:00:00Z', role: 'origin' };
test('country aliases aggregate without counting the same observation twice', () => {
  const out = countryHistory([row, { ...row, country: 392 }, { ...row, id: 'event-2:origin', country: 'JPN', at: '2026-10-20T12:00:00Z' }], config, shapes);
  expect(out.observations).toBe(2);
  expect(out.groups).toHaveLength(1);
  expect(out.groups[0].count).toBe(2);
  expect(out.groups[0].first).toBeLessThan(out.groups[0].last);
});
test('country roles remain different observations and never become a rate', () => {
  const out = countryHistory([row, { ...row, id: 'event-1:billing', role: 'billing' }], config, shapes);
  expect(out.groups[0].roles).toEqual(['origin', 'billing']);
  expect(out.groups[0]).not.toHaveProperty('rate');
});
test('unknown countries and invalid identities/time are explicitly accounted for', () => {
  const out = countryHistory(
    [
      { ...row, country: null },
      { ...row, id: 'r2', at: 'invalid' },
      { ...row, id: '' }
    ],
    config,
    shapes
  );
  expect(out.unknown).toBe(1);
  expect(out.invalid).toBe(2);
  expect(out.groups).toEqual([]);
});
test('conflicting observation identities fail closed', () => {
  expect(() => countryHistory([row, { ...row, country: 'FR' }], config, shapes)).toThrow('conflict');
});
test('inactive reference values are not silently accepted', () => {
  const out = countryHistory([row], config, shapes, [{ sourceValue: 'JP', isActive: false } as any]);
  expect(out.unknown).toBe(1);
});

test('non-scalar or boolean observation IDs are invalid, never stringified into fake identities', () => {
  const out = countryHistory(
    [
      { ...row, id: {} },
      { ...row, id: true },
      { ...row, id: NaN }
    ],
    config,
    shapes
  );
  expect(out.invalid).toBe(3);
  expect(out.observations).toBe(0);
});

test('conflicting original timestamps cannot collapse through JavaScript millisecond precision', () => {
  expect(() =>
    countryHistory(
      [
        { ...row, at: '2026-10-20T11:10:00.123456Z' },
        { ...row, at: '2026-10-20T11:10:00.123457Z' }
      ],
      config,
      shapes
    )
  ).toThrow('conflict');
});
