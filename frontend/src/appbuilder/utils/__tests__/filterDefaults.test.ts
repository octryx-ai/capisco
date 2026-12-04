/**
 * Filter defaults: the value lives in the page configuration, so removing it there yields an empty filter.
 * The own-tenant default is a symbol resolved at runtime, so users never see the page builder's tenant.
 */
import { OWN_TENANT, hasFilterDefault, resolveFilterDefault } from '../filterDefaults';
import { _resetTenants, ensureTenants } from '../tenants';

const respondWith = (rowList: any[]) => {
  (global as any).fetch = jest.fn(() => Promise.resolve({
    ok: true,
    json: () => Promise.resolve(rowList)
  })) as any;
};

describe('resolveFilterDefault', () => {
  beforeEach(() => {
    _resetTenants();
  });

  test('with no configured default the filter stays empty', () => {
    expect(resolveFilterDefault(undefined)).toBe('');
    expect(resolveFilterDefault(null)).toBe('');
    expect(resolveFilterDefault('')).toBe('');
  });

  test('a literal value is taken over unchanged', () => {
    expect(resolveFilterDefault('OPEN')).toBe('OPEN');
    expect(resolveFilterDefault('24')).toBe('24');
  });

  test("the symbol yields the user's own tenant", async () => {
    respondWith([
      { id: 1, name: 'Host', externalKey: '0', parentId: null, own: false },
      { id: 25, name: 'Northern Retail', externalKey: '24', parentId: 1, own: true },
      { id: 41, name: 'Southern Retail', externalKey: '58', parentId: 1, own: false }
    ]);
    await ensureTenants();

    expect(resolveFilterDefault(OWN_TENANT)).toBe('24');
  });

  test('an administrator without an own tenant: the symbol means "all"', async () => {
    // No entry carries own - which is exactly what the server returns for an
    // ADMIN who is not assigned to any tenant. Slipping a tenant in would hide
    // data from them that they are meant to see.
    respondWith([
      { id: 1, name: 'Host', externalKey: '0', parentId: null },
      { id: 41, name: 'Southern Retail', externalKey: '58', parentId: 1 }
    ]);
    await ensureTenants();

    expect(resolveFilterDefault(OWN_TENANT)).toBe('');
  });

  test('if the fetch fails nothing is preset', async () => {
    (global as any).fetch = jest.fn(() => Promise.reject(new Error('Netz weg'))) as any;
    await ensureTenants();

    expect(resolveFilterDefault(OWN_TENANT)).toBe('');
  });
});

describe('hasFilterDefault', () => {
  test('recognises a configured default', () => {
    expect(hasFilterDefault(OWN_TENANT)).toBe(true);
    expect(hasFilterDefault('24')).toBe(true);
  });

  test('empty, null and absent do not count as a default', () => {
    expect(hasFilterDefault('')).toBe(false);
    expect(hasFilterDefault(null)).toBe(false);
    expect(hasFilterDefault(undefined)).toBe(false);
  });
});

describe('explicit URL prefill', () => {
  test('keeps existing filters unchanged unless a parameter is configured', () => {
    expect(resolveFilterDefault('north', undefined, '?tenant=south')).toBe('north');
  });
  test('takes the configured URL value, including decoded text and leading zeros', () => {
    expect(resolveFilterDefault('north', 'tenant', '?tenant=00039')).toBe('00039');
    expect(resolveFilterDefault('', 'segment', '?segment=Caf%C3%A9%3A+Travel')).toBe('Café: Travel');
  });
  test('uses the existing default when the configured parameter is absent', () => {
    expect(resolveFilterDefault('2026-10-04', 'date_from', '?tenant=south')).toBe('2026-10-04');
  });
  test('retains an explicitly empty parameter instead of silently narrowing the context', () => {
    expect(resolveFilterDefault('north', 'tenant', '?tenant=')).toBe('');
  });
});
