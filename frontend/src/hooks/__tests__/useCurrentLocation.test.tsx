import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  resolveCurrentApp, resolveActivePath, findMenuItemByPath, currentPageId, useCurrentLocation, PAGE_CHANGED_EVENT,
} from '../useCurrentLocation';

vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ getApiHeaders: () => ({}), getBackendUrl: () => '' }) }));
vi.mock('../../utils/apiCache', () => ({ cachedGet: vi.fn(() => Promise.resolve([])) }));

const sales = { id: 34, name: 'Sales Management', startPath: '/sales/orders', menu: [{ id: 35, path: '/sales', children: [
  { id: 36, path: '/sales/orders' }, { id: 37, path: '/sales/orders/archive' },
] }] };
const platform = { id: 1, name: 'Platform', startPath: '/appbuilder', menu: [{ id: 2, path: '/users' }] };

describe('resolving the current location', () => {
  it('finds the app by menu, by friendly slug, and keeps the stored app on a technical viewer URL', () => {
    expect(resolveCurrentApp('/sales/orders/12', [platform, sales], null)?.id).toBe(34);
    expect(resolveCurrentApp('/sales-management/overview', [platform, sales], null)?.id).toBe(34);
    expect(resolveCurrentApp('/appbuilder/9/view', [platform, sales], '34')?.id).toBe(34);
    expect(resolveCurrentApp('/nowhere', [platform, sales], null)).toBeNull();
  });

  it('ties a viewer page without application to the app whose menu lists it, preferring the active workspace', () => {
    const billing = { id: 60, name: 'Billing', startPath: '/appbuilder/52/view', menu: [{ id: 61, path: '/appbuilder/45/view' }] };
    const shipping = { id: 70, name: 'Shipping', startPath: '/appbuilder/59/view', menu: [{ id: 71, path: '/appbuilder/45/view' }] };
    // No stored app (direct link): the menu decides.
    expect(resolveCurrentApp('/appbuilder/52/view', [platform, billing], null)?.id).toBe(60);
    // Stored app does not list the page: the owner wins.
    expect(resolveCurrentApp('/appbuilder/52/view', [platform, billing], '34')?.id).toBe(60);
    // Two owners: the active workspace's app, else the first.
    expect(resolveCurrentApp('/appbuilder/45/view', [billing, shipping], null, new Set(['70']))?.id).toBe(70);
    expect(resolveCurrentApp('/appbuilder/45/view', [billing, shipping], null)?.id).toBe(60);
    // The stored app lists it too: it stays.
    expect(resolveCurrentApp('/appbuilder/45/view', [billing, shipping], '70')?.id).toBe(70);
  });

  it('finds the app by its maintained English address, and still by the address its stored name gave it', () => {
    const orders = { id: 34, name: 'Gestion des commandes (copie)', slug: 'order-management', startPath: '/order-management/analytics', menu: [] };
    expect(resolveCurrentApp('/order-management/customers', [platform, orders], null)?.id).toBe(34);
    expect(resolveCurrentApp('/gestion-des-commandes-copie/orders', [platform, orders], null)?.id).toBe(34);
  });

  it('picks the longest matching menu path and its item', () => {
    const path = resolveActivePath('/sales/orders/archive/3', sales, []);
    expect(path).toBe('/sales/orders/archive');
    expect(findMenuItemByPath(sales.menu, path)?.id).toBe(37);
  });

  it('takes the page from the editor route first, then from the viewer', () => {
    (window as any).appBuilderPageId = 77;
    expect(currentPageId('/appbuilder/5/edit')).toBe(5);
    expect(currentPageId('/sales/overview')).toBe(77);
    (window as any).appBuilderPageId = undefined;
    expect(currentPageId('/sales/overview')).toBeNull();
  });

  it('follows the viewer when it announces a new page', () => {
    const Probe = () => {
      const here = useCurrentLocation({ applications: [sales], menuItems: [] });
      return <span data-testid="here">{`${here.pageId}|${here.applicationId}|${here.menuItemId}`}</span>;
    };
    render(<MemoryRouter initialEntries={['/sales/orders']}><Probe /></MemoryRouter>);
    expect(screen.getByTestId('here').textContent).toBe('null|34|36');
    act(() => { (window as any).appBuilderPageId = 12; document.dispatchEvent(new CustomEvent(PAGE_CHANGED_EVENT)); });
    expect(screen.getByTestId('here').textContent).toBe('12|34|36');
    (window as any).appBuilderPageId = undefined;
  });
});
