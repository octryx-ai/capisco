import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock('axios', () => ({ default: http }));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), hasRole: (role: string) => role === 'ADMIN' }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../../hooks/useWorkspaces', () => ({ default: () => ({ active: null }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options: any = {}) => String(options.defaultValue ?? _key).replace(/\{\{(\w+)\}\}/g, (_m: string, k: string) => String(options[k] ?? ''))
  })
}));
vi.mock('../../../Objects/graph/ObjectGraphCanvas', () => ({ ObjectGraphCanvas: () => <div data-testid="schema-graph" /> }));

import OntologyEditorPage from '../OntologyEditorPage';

const empty = { objectTypes: [], relations: [], timeEvents: [], taxonomies: [], specializations: [] };
const assignment = (assigned: number[]) => ({
  ontologyId: 9,
  workspaces: [
    { id: 1, key: 'sales', name: 'Sales', assigned: assigned.includes(1), ownOntology: false },
    { id: 2, key: 'plant', name: 'Plant', assigned: assigned.includes(2), ownOntology: true }
  ]
});

const mount = (scope: string) =>
  render(
    <MemoryRouter initialEntries={[`/ontology?workspace=${scope}`]}>
      <OntologyEditorPage />
    </MemoryRouter>
  );

beforeEach(() => {
  Object.values(http).forEach(fn => fn.mockReset());
  http.get.mockImplementation((url: string) => {
    if (url.endsWith('/scopes')) return Promise.resolve({ data: [{ key: '_global', name: 'Global', global: true }, { key: 'sales', name: 'Sales', global: false }] });
    if (url.endsWith('/global/assignments')) return Promise.resolve({ data: assignment([2]) });
    if (url.endsWith('/sources')) return Promise.resolve({ data: [] });
    if (url.endsWith('/navigation')) return Promise.resolve({ data: [] });
    if (url.endsWith('/detections/latest')) return Promise.resolve({ data: '' });
    return Promise.resolve({ data: { scope: { key: '_global', name: 'Global', global: true }, draft: null, versions: [], published: empty } });
  });
  http.put.mockResolvedValue({ data: assignment([1, 2]) });
});

describe('Global ontology assignment', () => {
  it('lets an administrator choose the workspaces that use the Global ontology', async () => {
    mount('_global');
    fireEvent.click(await screen.findByRole('button', { name: 'Assign to workspaces' }));
    const sales = await screen.findByRole('checkbox', { name: 'Sales' });
    expect(sales).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Plant/ })).toBeChecked();
    expect(screen.getByText('(uses its own ontology)')).toBeInTheDocument();
    fireEvent.click(sales);
    fireEvent.click(screen.getByRole('button', { name: 'Save assignment' }));
    await waitFor(() => expect(http.put).toHaveBeenCalledWith('/api/ontology/admin/global/assignments', { workspaceIds: [2, 1] }, expect.anything()));
    expect(await screen.findByText('Assignment saved.')).toBeInTheDocument();
  });

  it('offers the assignment only on the Global ontology', async () => {
    mount('sales');
    await screen.findByRole('option', { name: 'Sales' });
    expect(screen.queryByRole('button', { name: 'Assign to workspaces' })).toBeNull();
  });
});
