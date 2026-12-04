import { describe, expect, it } from 'vitest';
import { parseParameters, validateParameterValues, initialParameterValues } from '../schema';
const field = (patch: Record<string, unknown> = {}) => ({ name: 'scope', label: 'Scope', type: 'string', required: false, maxLength: 200, ...patch });
describe('declared parameter contract', () => {
  it('normalizes optional null or blank labels to the safe parameter name as the server registration contract does', () => {
    for (const label of [undefined, null, '', '  ']) expect(parseParameters([field({ label })])![0].label).toBe('scope');
    expect(parseParameters([field({ label: 42 })])).toBeNull();
  });
  it('preserves zero, false, required booleans and leading-zero text IDs without undeclared fields', () => {
    const schema = parseParameters([
      field({ name: 'count', type: 'integer', defaultValue: '0', required: true }),
      field({ name: 'dryRun', type: 'boolean', defaultValue: 'false', required: true }),
      field({ name: 'code', defaultValue: '001234' })
    ])!;
    const result = validateParameterValues(schema, { ...initialParameterValues(schema), injected: 'drop' });
    expect(result.valid).toBe(true);
    expect(JSON.parse(result.json)).toEqual({ count: 0, dryRun: false, code: '001234' });
  });
  it('does not silently select a required enum or require boolean true', () => {
    const schema = parseParameters([
      field({ type: 'enum', required: true, options: ['quick', 'full'] }),
      field({ name: 'flag', type: 'boolean', required: true })
    ])!;
    expect(validateParameterValues(schema, { scope: '', flag: 'false' }).issues).toEqual({ scope: 'required' });
    expect(validateParameterValues(schema, { scope: 'other', flag: 'true' }).issues).toEqual({ scope: 'option' });
    expect(validateParameterValues(schema, { scope: 'quick', flag: 'false' }).valid).toBe(true);
  });
  it.each(['NaN', 'Infinity', '0x10', '9007199254740992', '1.5'])('rejects invalid/unsafe integer %s', value => {
    expect(validateParameterValues([field({ type: 'integer' })] as any, { scope: value }).valid).toBe(false);
  });
  it('enforces string bounds and total action size, accepts bounded decimal numbers', () => {
    expect(validateParameterValues([field({ maxLength: 3 })] as any, { scope: 'four' }).valid).toBe(false);
    expect(validateParameterValues([field({ type: 'number' })] as any, { scope: '-1.25e2' }).json).toBe('{"scope":-125}');
    const schema = Array.from({ length: 5 }, (_, i) => field({ name: 'p' + i, maxLength: 2000 }));
    expect(validateParameterValues(schema as any, Object.fromEntries(schema.map(p => [p.name, 'a'.repeat(2000)]))).valid).toBe(false);
  });
  it.each(['__proto__', 'prototype', 'constructor'])('rejects unsafe schema names %s', name => expect(parseParameters([field({ name })])).toBeNull());
  it('rejects duplicates, huge schemas/options and invalid defaults', () => {
    expect(parseParameters([field(), field()])).toBeNull();
    expect(parseParameters(Array.from({ length: 31 }, (_, i) => field({ name: 'p' + i })))).toBeNull();
    expect(parseParameters([field({ type: 'enum', options: Array.from({ length: 51 }, (_, i) => String(i)) })])).toBeNull();
    expect(parseParameters([field({ type: 'enum', options: ['a', 'a'] })])).toBeNull();
    expect(parseParameters([field({ type: 'enum', options: [' a '] })])).toBeNull();
    expect(parseParameters([field({ type: 'boolean', defaultValue: 'yes' })])).toBeNull();
    expect(parseParameters([field({ maxLength: 0 })])).toBeNull();
    expect(parseParameters([field({ defaultValue: 'a'.repeat(8001) })])).toBeNull();
    expect(parseParameters([field({ type: 'integer', defaultValue: '1e2' })])).toBeNull();
  });
});
