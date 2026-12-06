import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const http = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), delete: vi.fn(), post: vi.fn() }));
vi.mock('axios', () => ({ default: http }));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../../hooks/useWorkspaces', () => ({ default: () => ({ active: { key: 'shop' } }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (_key: string, options: any = {}) => String(options.defaultValue ?? _key).replace(/\{\{(\w+)\}\}/g, (_m: string, k: string) => String(options[k] ?? ''))
  })
}));
// The canvas needs a real browser: node buttons and a "drag" button stand in for it.
const canvas = vi.hoisted(() => ({ positions: undefined as any }));
vi.mock('../../graph/ObjectGraphCanvas', () => ({
  ObjectGraphCanvas: ({ nodes, positions, onMoved }: any) => {
    canvas.positions = positions;
    return (
      <div data-testid="canvas">
        {nodes.map((n: any) => <span key={n.id}>card {n.id}</span>)}
        <button type="button" onClick={() => onMoved({ [nodes[0].id]: { x: 5, y: 7 } }, true)}>drag</button>
      </div>
    );
  }
}));

import ObjectExplorerPage from '../ObjectExplorerPage';
import { MAX_NODES, parseNodeId, room } from '../explorerGraph';

const typeInfo = (key: string) => ({ key, name: key, plural: `${key}s`, icon: 'box' });
const customer = {
  type: typeInfo('customer'), lineage: [], id: '1', title: 'Ada', properties: [], concepts: [], timeline: [], actions: [],
  relations: [
    { relation: 'order_customer', name: 'Orders', direction: 'backward', type: typeInfo('order'), items: [], more: false, unavailable: false, total: 2, columns: [] },
    { relation: 'customer_country', name: 'Country', direction: 'forward', type: typeInfo('country'), items: [], more: false, unavailable: false, total: 1, columns: [] },
    { relation: 'customer_notes', name: 'Notes', direction: 'backward', type: typeInfo('note'), items: [], more: false, unavailable: false, total: 0, columns: [] }
  ]
};
const related = (relation: string, type: string, ids: string[], direction = 'backward') => ({
  relation, name: relation, direction, type: typeInfo(type), more: false, unavailable: false, total: ids.length, columns: [],
  items: ids.map(id => ({ type, id, title: `${type} ${id}`, properties: [] }))
});
let saved: any = null;

const mount = () => render(
  <MemoryRouter initialEntries={['/objects/explore/customer/1']}>
    <Routes><Route path="/objects/explore/:type/:id" element={<ObjectExplorerPage />} /></Routes>
  </MemoryRouter>
);

beforeEach(() => {
  Object.values(http).forEach(fn => fn.mockReset());
  saved = null;
  http.get.mockImplementation((url: string, options: any) => {
    if (url.includes('/explorer-layouts/')) return Promise.resolve({ data: saved || '' });
    if (url.endsWith('/relations/order_customer')) return Promise.resolve({ data: related('order_customer', 'order', ['10', '11'].slice(0, options.params.limit)) });
    if (url.endsWith('/relations/customer_country')) return Promise.resolve({ data: related('customer_country', 'country', ['NL'], 'forward') });
    return Promise.resolve({ data: customer });
  });
  http.put.mockResolvedValue({ data: {} });
  http.delete.mockResolvedValue({ data: '' });
});

afterEach(() => vi.useRealTimers());

describe('Object explorer', () => {
  it('bounds a step by the card limit and reads node ids with colons', () => {
    expect(room({ nodes: [], edges: [] } as any, 10)).toBe(10);
    expect(room({ nodes: new Array(MAX_NODES - 3).fill({}), edges: [] } as any, 10)).toBe(3);
    expect(room({ nodes: new Array(MAX_NODES).fill({}), edges: [] } as any, 10)).toBe(0);
    expect(parseNodeId('event:2026:01')).toEqual({ type: 'event', objectId: '2026:01' });
  });

  it('expands every relation with objects at once and saves the steps for the user', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Expand all' }));
    expect(await screen.findByText('card country:NL')).toBeInTheDocument();
    expect(screen.getByText('card order:10')).toBeInTheDocument();
    expect(screen.getByText('card order:11')).toBeInTheDocument();
    expect(http.get.mock.calls.filter(([url]) => url.includes('/relations/')).map(([url]) => url.split('/').pop()))
      .toEqual(['order_customer', 'customer_country']);
    await waitFor(() => expect(http.put).toHaveBeenCalled(), { timeout: 2000 });
    const [url, body] = http.put.mock.calls[http.put.mock.calls.length - 1];
    expect(url).toBe('/api/ontology/runtime/explorer-layouts/customer/1');
    expect(body.steps).toEqual([
      { from: 'customer:1', relation: 'order_customer', direction: 'backward' },
      { from: 'customer:1', relation: 'customer_country', direction: 'forward' }
    ]);
    expect(body.limit).toBe(10);
  });

  it('replays a saved layout through the runtime and puts the cards back', async () => {
    saved = { limit: 25, steps: [{ from: 'customer:1', relation: 'order_customer', direction: 'backward' },
      { from: 'order:99', relation: 'gone', direction: 'forward' }], positions: { 'customer:1': { x: 40, y: 50 } } };
    mount();
    expect(await screen.findByText('card order:11')).toBeInTheDocument();
    expect(canvas.positions).toEqual({ 'customer:1': { x: 40, y: 50 } });
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('25');
    expect(http.get.mock.calls.some(([url]) => url.endsWith('/relations/gone')), 'a step from a node that did not come back is skipped').toBe(false);
    expect(http.put).not.toHaveBeenCalled();
  });

  it('saves a dragged card and forgets the layout on reset', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'drag' }));
    await waitFor(() => expect(http.put).toHaveBeenCalled(), { timeout: 2000 });
    expect(http.put.mock.calls[0][1].positions).toEqual({ 'customer:1': { x: 5, y: 7 } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Reset' })); });
    expect(http.delete).toHaveBeenCalledWith('/api/ontology/runtime/explorer-layouts/customer/1', expect.anything());
  });
});
