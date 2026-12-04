/**
 * "Search settings" must reach the grid's fields while their sections are
 * collapsed, and the server-loading sections must not load before they are
 * opened (or searched).
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { PropsSearchContext } from '../../../components/props';

vi.mock('../../../utils/backend', () => ({ getBackendUrl: () => '', getAuthHeaders: () => ({}) }));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../services/MappingListService', () => ({ default: { getAllMappingLists: vi.fn().mockResolvedValue([]) }, setAuthContext: vi.fn() }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQueryNames: () => [], usePageQuery: () => ({ data: [], exists: false, loading: false }) }));

import { TableProperties } from '../properties/TableProperties';

afterEach(() => { window.localStorage.clear(); vi.unstubAllGlobals(); });

const component = { id: 'grid', type: 'aggrid', dataset: '9', properties: { query: 'SELECT 1', pageSize: '50' } };
const draw = (query: string) => render(
  <PropsSearchContext.Provider value={query}>
    <TableProperties component={component as any} containerId="c" onUpdateComponent={vi.fn()} datasets={[]} dataSources={[]} />
  </PropsSearchContext.Provider>
);

test('collapsed sections stay closed and lazy ones unloaded without a search', async () => {
  const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ columns: ['a'], rows: [] }) }));
  vi.stubGlobal('fetch', fetch);
  await act(async () => { draw(''); });
  expect(screen.getByRole('button', { name: 'Pagination' })).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('combobox', { name: 'Default page size' })).toBeNull();
  // A lazy section renders nothing and loads nothing while its card is closed.
  expect(screen.queryByText('Show action bar')).toBeNull();
  expect(fetch.mock.calls.some(([url]) => String(url).includes('/api/workflows'))).toBe(false);
});

test('a search opens every section, so fields of collapsed (and lazy) sections can be found', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => [] })));
  await act(async () => { draw('page size'); });
  expect(screen.getByRole('combobox', { name: 'Default page size' })).toHaveValue('50');
  expect(screen.getByText('Show action bar')).toBeInTheDocument();
});
