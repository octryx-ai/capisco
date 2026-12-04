import { canonicalCode, parseRoles, resolveCountry, countryName } from '../countryModel';
import shapes from '../../../assets/countries.json';
describe('verified country outlines and reference resolution', () => {
  test.each([
    [392, 'Japan'],
    ['0840', 'United States of America'],
    [250, 'France'],
    ['528', 'Netherlands'],
    ['JP', 'Japan'],
    ['USA', 'United States of America']
  ])('%s resolves to %s', (code, name) => expect(resolveCountry(code, shapes)?.name).toBe(name));
  test.each([null, undefined, '', 0, '000', 'n/a', 'NULL', 'unrecognized'])('%s remains unknown', code => expect(resolveCountry(code, shapes)).toBeNull());
  test('identifiers are unique and polygons carry finite geographic bounds', () => {
    expect(new Set(shapes.map(s => s.id)).size).toBe(shapes.length);
    expect(shapes.every(s => s.path.startsWith('M') && s.bounds.every(Number.isFinite))).toBe(true);
  });
  test('reference aliases use geographic names and inactive references fail closed', () => {
    const ref: any = [{ sourceValue: '392', sourceValues: ['JP', 'JPN'], displayValue: 'JPN, JP', isActive: true }];
    expect(resolveCountry('JPN', shapes, ref)?.name).toBe('Japan');
    ref[0].isActive = false;
    expect(resolveCountry('JP', shapes, ref)).toBeNull();
    expect(resolveCountry('FR', shapes, ref)).toBeNull();
  });
  test('role configuration is bounded and colors cannot inject CSS', () => {
    expect(() => parseRoles(Array(9).fill({ field: 'country' }))).toThrow();
    expect(() => parseRoles('[{}]')).toThrow();
    expect(parseRoles('[{"field":"country","color":"url(remote)"}]')[0].color).toBeUndefined();
    expect(canonicalCode('0010')).toBe('10');
  });
});

test('country labels follow the interface language', () => {
  const shape = resolveCountry('JP', shapes)!.shape!;
  expect(countryName(shape, 'fr')).toBe('Japon');
  expect(countryName(shape, 'en')).toBe('Japan');
});
