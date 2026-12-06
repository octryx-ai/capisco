import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('axios', () => ({ default: http }));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../hooks/useWorkspaces', () => ({ default: () => ({ active: null }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key: string, options: any = {}) => String(options.defaultValue ?? _key) })
}));

import ObjectSearchPage from '../ObjectSearchPage';

const types = [
  { key: 'asset', name: 'Asset', plural: 'Assets', icon: 'machine' },
  { key: 'machine', name: 'Machine', plural: 'Machines', icon: 'machine', parent: 'asset' }
];
const hits = [{ type: types[1], id: '1', title: 'Press 1', properties: [{ column: 'status', label: 'Status', kind: 'STATUS', value: 'running' }] }];
const facets = [{ taxonomy: 'asset_class', name: 'Asset classes', unmapped: 1, nodes: [
  { code: 'equipment', label: 'Equipment', parent: null, count: 1, total: 3 },
  { code: 'production', label: 'Production', parent: 'equipment', count: 2, total: 2 }] }];

const params = (call: any[]) => call[1].params;

beforeEach(() => {
  http.get.mockReset();
  http.get.mockImplementation((url: string) =>
    Promise.resolve({ data: url.endsWith('/types') ? types : url.endsWith('/facets') ? facets : hits }));
});

describe('Object search', () => {
  it('searches after two characters and links each hit to its object page', async () => {
    render(<MemoryRouter><ObjectSearchPage /></MemoryRouter>);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Search by name or key' }), { target: { value: 'pr' } });
    expect((await screen.findByRole('link', { name: /Press 1/ })).getAttribute('href')).toBe('/objects/machine/1');
    expect(screen.getByText('running', { selector: '.obj-chip' })).toBeTruthy();
    const searches = http.get.mock.calls.filter(c => c[0] === '/api/ontology/runtime/search');
    expect(params(searches[searches.length - 1])).toEqual({ q: 'pr' });
  });

  it('narrows by a super type and a concept from the tree facet, counts rolled up', async () => {
    render(<MemoryRouter><ObjectSearchPage /></MemoryRouter>);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Assets' }))[0]);
    const equipment = await screen.findByRole('button', { name: /Equipment\s*3/ });
    expect(screen.getByRole('button', { name: /Production\s*2/ })).toBeTruthy();
    fireEvent.click(equipment);
    await waitFor(() => {
      const searches = http.get.mock.calls.filter(c => c[0] === '/api/ontology/runtime/search');
      expect(params(searches[searches.length - 1])).toEqual({ type: 'asset', concept: ['asset_class:equipment'] });
    });
    expect(screen.getByText('Unclassified')).toBeTruthy();
  });

  it('says so when no type is published', async () => {
    http.get.mockResolvedValue({ data: [] });
    render(<MemoryRouter><ObjectSearchPage /></MemoryRouter>);
    expect(await screen.findByText('No object types published for you yet')).toBeTruthy();
  });
});
