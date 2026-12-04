/**
 * The header strip at run time. Protected: a page without the definition looks and behaves exactly as before; the
 * values are in place before the first queries; a select applies at once, a text on Enter; the address carries the
 * choice; a tenant the user may not see is never taken, not even from a link; a filter bar on the same page does not
 * wipe the header's values.
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_k: string, o?: any) => String(o?.defaultValue ?? _k).replace(/\{\{(\w+)\}\}/g, (_m: string, k: string) => String(o?.[k] ?? '')),
    i18n: { language: 'de' }
  })
}));
vi.mock('../../utils/tenants', () => ({
  useTenants: () => true,
  tenantsLoaded: () => true,
  tenantError: () => null,
  ownTenant: () => '57',
  tenantOptions: () => [{ value: '24', label: 'Contoso' }, { value: '57', label: 'Northwind' }]
}));

import { useAppBuilderStore } from '../../store';
import { PageFilterHeader } from '../PageFilterHeader';
import { FilterBarComponent } from '../../modules/filterbar/FilterBarComponent';
import { resetHeader } from '../state';

const def = {
  time: { name: 'range', format: 'short', ranges: ['15m', '1h', '24h', '7d'], defaultValue: '24h' },
  live: { name: 'live', options: ['off', '15s', '1m'], defaultValue: 'off' },
  filters: [
    { name: 'tenant', label: 'Tenant', type: 'select', optionsSource: 'tenants', defaultValue: '${tenant.own}' },
    { name: 'customer', label: 'Customer', type: 'text' }
  ]
};
const filters = () => (window as any).appBuilderPageFilters || {};
const setPage = (settings: Record<string, any>) => act(() => { useAppBuilderStore.getState().setSettings(settings as any); });

let changes = 0;
const countChanges = () => { changes += 1; };
beforeEach(() => { changes = 0; document.addEventListener('appbuilder-filters-changed', countChanges); });
afterEach(() => {
  cleanup();
  document.removeEventListener('appbuilder-filters-changed', countChanges);
  resetHeader();
  setPage({});
  window.history.replaceState({}, '', '/');
  delete (window as any).appBuilderPageFilters;
});

test('a page without the definition renders nothing and publishes nothing', () => {
  setPage({ title: 'Old page' });
  const { container } = render(<PageFilterHeader />);
  expect(container.innerHTML).toBe('');
  expect((window as any).appBuilderPageFilters).toBeUndefined();
});

test('values are in place on mount, silently; a select applies at once and writes the address', () => {
  setPage({ pageFilters: def });
  render(<PageFilterHeader />);
  expect(filters()).toMatchObject({ range: '24h', 'range.spec': 'last 24 hours', live: 'off', tenant: '57', customer: '' });
  expect(changes).toBe(0);

  fireEvent.change(screen.getByRole('combobox', { name: 'Tenant' }), { target: { value: '24' } });
  expect(filters().tenant).toBe('24');
  expect(changes).toBe(1);
  expect(new URLSearchParams(window.location.search).get('f.tenant')).toBe('24');

  fireEvent.change(screen.getByRole('combobox', { name: 'Auto refresh' }), { target: { value: '15s' } });
  expect(filters().live).toBe('15s');
});

test('a text filter applies on Enter, not while typing', () => {
  setPage({ pageFilters: def });
  render(<PageFilterHeader />);
  const input = screen.getByRole('searchbox');
  fireEvent.change(input, { target: { value: 'shop-al' } });
  expect(filters().customer).toBe('');
  expect(changes).toBe(0);
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(filters().customer).toBe('shop-al');
  expect(changes).toBe(1);
});

test('the time range: a quick range applies on click', () => {
  setPage({ pageFilters: def });
  render(<PageFilterHeader />);
  fireEvent.click(screen.getByRole('button', { name: /Time range/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Last 7 days' }));
  expect(filters()).toMatchObject({ range: '7d', 'range.spec': 'last 7 days' });
  expect(new URLSearchParams(window.location.search).get('f.range')).toBe('7d');
});

test('a link reproduces the view; a tenant the user may not see is not taken from it', () => {
  window.history.replaceState({}, '', '/?f.range=1h&f.live=1m&f.tenant=24&f.customer=shop');
  setPage({ pageFilters: def });
  render(<PageFilterHeader />);
  expect(filters()).toMatchObject({ range: '1h', live: '1m', tenant: '24', customer: 'shop' });
  cleanup();
  resetHeader();

  window.history.replaceState({}, '', '/?f.tenant=7');
  render(<PageFilterHeader />);
  // not offered, not published: "All" - for a tenant user that is their own scope, enforced by the server
  expect(filters().tenant).toBe('');
  expect((screen.getByRole('combobox', { name: 'Tenant' }) as HTMLSelectElement).value).toBe('');
});

test('a filter bar on the same page keeps the header values when it writes its own', () => {
  setPage({ pageFilters: def });
  render(<>
    <PageFilterHeader />
    <FilterBarComponent component={{ id: 'bar', type: 'filterbar', content: '', properties: {
      filters: JSON.stringify([{ name: 'zone', label: 'Zone', type: 'select', options: ['cancel', 'review'] }]) } } as any} editMode={false} {...({} as any)} />
  </>);
  fireEvent.change(screen.getByRole('combobox', { name: 'Zone' }), { target: { value: 'review' } });
  expect(filters()).toMatchObject({ zone: 'review', range: '24h', tenant: '57' });
});
