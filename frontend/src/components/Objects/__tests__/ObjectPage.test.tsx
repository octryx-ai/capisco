import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('axios', () => ({ default: http }));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../hooks/useWorkspaces', () => ({ default: () => ({ active: { key: 'sales' } }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (_key: string, options: any = {}) => String(options.defaultValue ?? _key).replace(/\{\{(\w+)\}\}/g, (_m: string, k: string) => String(options[k] ?? ''))
  })
}));

import ObjectPage from '../ObjectPage';

const status = { column: 'status', label: 'Status', kind: 'STATUS', value: 'shipped' };
const order = {
  type: { key: 'order', name: 'Order', plural: 'Orders', icon: 'cart' },
  lineage: [{ key: 'order', name: 'Order', plural: 'Orders', icon: 'cart' }],
  id: '10',
  title: 'SO-10',
  properties: [
    { ...status, concept: { taxonomy: 'state', taxonomyName: 'Order states', property: 'Status', path: [{ code: 'done', label: 'Done' }, { code: 'shipped', label: 'Shipped' }] } },
    { column: 'total', label: 'Total', kind: 'AMOUNT', value: 99.5 },
    { column: 'country', label: 'Country', kind: 'COUNTRY', value: 'NL' }
  ],
  concepts: [{ taxonomy: 'state', taxonomyName: 'Order states', property: 'Status', path: [{ code: 'done', label: 'Done' }, { code: 'shipped', label: 'Shipped' }] }],
  relations: [
    { relation: 'order_customer', name: 'Customer', direction: 'forward', type: { key: 'customer', name: 'Customer', plural: 'Customers', icon: 'person' },
      items: [{ type: 'customer', id: '1', title: 'Ada Lane', properties: [] }], more: false, unavailable: false, total: 1, columns: [] },
    { relation: 'order_items', name: 'Items', direction: 'backward', type: { key: 'item', name: 'Item', plural: 'Items', icon: 'box', page: '/appbuilder/5/view?item={id}' },
      items: [{ type: 'item', id: '3', title: 'Lamp', properties: [{ column: 'qty', label: 'Quantity', kind: 'AMOUNT', value: 2 }] }],
      more: true, unavailable: false, total: 14, columns: [{ column: 'qty', label: 'Quantity', kind: 'AMOUNT' }] },
    { relation: 'order_notes', name: 'Notes', direction: 'backward', type: { key: 'note', name: 'Note', plural: 'Notes', icon: 'box' },
      items: [], more: false, unavailable: true, total: 0, columns: [] }
  ],
  timeline: [
    { event: 'order_events', name: 'Order events', time: '2026-01-02T10:00:00', title: 'shipped' },
    { event: 'order_events', name: 'Order events', time: '2026-01-01T09:00:00', title: 'created' }
  ],
  actions: [{ key: 'notify', label: 'Notify customer' }]
};

const mount = (path = '/objects/order/10') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/objects/:type/:id" element={<ObjectPage />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => http.get.mockReset());

describe('Object page', () => {
  it('shows the header, properties, related objects and the timeline', async () => {
    http.get.mockResolvedValue({ data: order });
    mount();
    expect(await screen.findByRole('heading', { name: 'SO-10' })).toBeTruthy();
    expect(screen.getByText('shipped', { selector: '.obj-chip' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ada Lane' }).getAttribute('href')).toBe('/objects/customer/1');
    expect(screen.getByRole('link', { name: 'Lamp' }).getAttribute('href')).toBe('/appbuilder/5/view?item=3');
    expect(screen.getByRole('columnheader', { name: 'Quantity' })).toBeTruthy();
    expect(screen.getByText('14')).toBeTruthy();
    expect(screen.getByText('Not available to you.')).toBeTruthy();
    expect(screen.getAllByText('Order events')).toHaveLength(2);
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Shipped' }).getAttribute('href')).toBe('/taxonomies?taxonomy=state&concept=shipped');
    expect(screen.getByRole('link', { name: /Explore/ }).getAttribute('href')).toBe('/objects/explore/order/10');
    expect(screen.getByTitle(/\(NL\)/)).toBeTruthy();
  });

  it('sends only workspace, type and id', async () => {
    http.get.mockResolvedValue({ data: order });
    mount('/objects/order/10?workspace=ops');
    await screen.findByRole('heading', { name: 'SO-10' });
    expect(http.get).toHaveBeenCalledWith('/api/ontology/runtime/objects/order/10', expect.objectContaining({ headers: {}, params: { workspace: 'ops' } }));
  });

  it('loads more related objects on request', async () => {
    http.get.mockImplementation((url: string) =>
      Promise.resolve({ data: String(url).includes('/relations/') ? { ...order.relations[1], items: [...order.relations[1].items, { type: 'item', id: '4', title: 'Desk' }], more: false } : order }));
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Show 14' }));
    expect(await screen.findByRole('link', { name: 'Desk' })).toBeTruthy();
    expect(http.get).toHaveBeenLastCalledWith('/api/ontology/runtime/objects/order/10/relations/order_items',
      expect.objectContaining({ headers: {}, params: { workspace: 'sales', direction: 'backward', limit: 100 } }));
  });

  it('runs an action of the type as its workflow on the server', async () => {
    http.get.mockResolvedValue({ data: order });
    http.post.mockResolvedValue({ data: { success: true } });
    mount('/objects/order/10?workspace=ops');
    fireEvent.click(await screen.findByRole('button', { name: 'Notify customer' }));
    expect(await screen.findByText('Notify customer done.')).toBeTruthy();
    expect(http.post).toHaveBeenCalledWith('/api/ontology/runtime/objects/order/10/actions/notify', {},
      expect.objectContaining({ params: { workspace: 'ops' } }));
  });

  it('says the same for a missing and a forbidden object', async () => {
    const refuse = (status: number) => (url: string) =>
      String(url).includes('/api/ontology/') ? Promise.reject({ response: { status } }) : Promise.resolve({ data: {} });
    http.get.mockImplementation(refuse(404));
    mount();
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'This object does not exist or is not visible to you.');
    http.get.mockImplementation(refuse(403));
    mount('/objects/order/11');
    await waitFor(() => expect(screen.getAllByRole('alert')[1].textContent).toBe('This object does not exist or is not visible to you.'));
  });
});
