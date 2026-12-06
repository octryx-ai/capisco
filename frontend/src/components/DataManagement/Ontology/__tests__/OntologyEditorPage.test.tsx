import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock('axios', () => ({ default: http }));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), hasRole: () => false }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../../hooks/useWorkspaces', () => ({ default: () => ({ active: { key: 'sales' } }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options: any = {}) => String(options.defaultValue ?? _key).replace(/\{\{(\w+)\}\}/g, (_m: string, k: string) => String(options[k] ?? ''))
  })
}));
// The canvas needs a real browser; a list of node buttons stands in for it.
vi.mock('../../../Objects/graph/ObjectGraphCanvas', () => ({
  ObjectGraphCanvas: ({ nodes, edges, onSelect }: any) => (
    <div data-testid="schema-graph" data-edges={edges.map((e: any) => `${e.kind}:${e.source}>${e.target}`).join(',')}>
      {nodes.map((n: any) => <button key={n.id} type="button" onClick={() => onSelect(n.id)}>node {n.name}</button>)}
    </div>
  )
}));

import OntologyEditorPage from '../OntologyEditorPage';

const customer = {
  key: 'customer', name: 'Customer', plural: 'Customers', icon: 'person', dataSourceName: 'shop', table: 'customers',
  keyColumn: 'id', titleColumn: 'name', status: 'SUGGESTED', datasetKey: 'customers',
  properties: [
    { column: 'id', label: 'Id', kind: 'KEY', visible: true },
    { column: 'name', label: 'Name', kind: 'TEXT', visible: true },
    { column: 'segment', label: 'Segment', kind: 'TEXT', visible: true, taxonomy: 'segment' }
  ],
  provenance: { signals: ['primary-key'], score: 1 }
};
const vip = { ...customer, key: 'vip', name: 'Vip', table: 'vips', status: 'ACCEPTED', properties: [], provenance: { signals: ['primary-key'], score: 1 } };
const relation = {
  key: 'order_customer', sourceType: 'vip', targetType: 'customer', sourceColumn: 'customer_id', targetColumn: 'id',
  cardinality: 'MANY_TO_ONE', forwardName: 'Customer', backwardName: 'Orders', status: 'SUGGESTED',
  provenance: { signals: ['name-pattern', 'value-overlap'], score: 0.98, matchRate: 0.96 }
};
const segment = { key: 'segment', name: 'Segments', status: 'SUGGESTED', source: { kind: 'VALUES', table: 'customers', codeColumn: 'segment' },
  concepts: [{ code: 'core', label: 'Core', altLabels: [] }, { code: 'premium', label: 'Premium', altLabels: [], parent: 'core' }],
  provenance: { signals: ['few-values'], score: 0.6 } };
const isa = { key: 'vip_is_customer', subType: 'vip', superType: 'customer', status: 'SUGGESTED', provenance: { signals: ['shared-key'], score: 0.9 } };
const model = { objectTypes: [customer, vip], relations: [relation], timeEvents: [], taxonomies: [segment], specializations: [isa] };
const overview = {
  scope: { key: 'sales', name: 'Sales', global: false },
  draft: { versionNumber: 2, state: 'DRAFT', acceptedTypes: 0, acceptedRelations: 0, acceptedTimeEvents: 0, openSuggestions: 4, model },
  versions: [
    { versionNumber: 2, state: 'DRAFT', acceptedTypes: 0, acceptedRelations: 0, acceptedTimeEvents: 0, openSuggestions: 4 },
    { versionNumber: 1, state: 'ARCHIVED', acceptedTypes: 3, acceptedRelations: 2, acceptedTimeEvents: 1, openSuggestions: 0, publishedBy: 'admin' }
  ],
  published: { objectTypes: [], relations: [], timeEvents: [] }
};

const mount = () =>
  render(
    <MemoryRouter initialEntries={['/ontology?workspace=sales']}>
      <OntologyEditorPage />
    </MemoryRouter>
  );

const select = async (name: string) => fireEvent.click(await screen.findByRole('button', { name: `node ${name}` }));

beforeEach(() => {
  Object.values(http).forEach(fn => fn.mockReset());
  http.get.mockImplementation((url: string) => {
    if (url.endsWith('/scopes')) return Promise.resolve({ data: [{ key: 'sales', name: 'Sales', global: false }] });
    if (url.endsWith('/sources')) return Promise.resolve({ data: [{ id: 3, name: 'shop', overlapCheck: true, sampleSize: 10000 }] });
    if (url.endsWith('/detections/latest')) return Promise.resolve({ data: '' });
    if (url.endsWith('/navigation')) return Promise.resolve({ data: [{ title: 'Objects', path: '/objects?workspace=sales', icon: 'Search', present: false }] });
    if (url.endsWith('/workflows')) return Promise.resolve({ data: [{ id: 4, name: 'Notify owner', active: true }] });
    if (url.includes('/classification/')) return Promise.resolve({ data: { taxonomy: 'segment', column: 'segment',
      mapped: [{ value: 'core', count: 3, concept: 'core', conceptLabel: 'Core', via: 'code' }], unmapped: [{ value: 'Prem.', count: 2 }] } });
    if (url.includes('/diff/')) return Promise.resolve({ data: [{ kind: 'taxonomy', key: 'segment', name: 'Segments', change: 'changed', fields: ['concepts'] }] });
    if (url.includes('/detections/')) return Promise.resolve({ data: { id: 'j1', state: 'DONE', dataSourceName: 'shop', phase: 'done', queries: 9, tables: 5,
      newTypes: 4, newRelations: 3, newTimeEvents: 1, newTaxonomies: 2, newSpecializations: 1 } });
    return Promise.resolve({ data: overview });
  });
  http.post.mockResolvedValue({ data: {} });
  http.put.mockResolvedValue({ data: {} });
});

describe('Ontology editor', () => {
  it('shows the schema graph with is-a edges, tab counts and the selected type in the side panel', async () => {
    mount();
    expect(await screen.findByText('Draft v2 · 4 open')).toBeTruthy();
    expect(screen.getByTestId('schema-graph').getAttribute('data-edges')).toBe('relation:vip>customer,isa:vip>customer');
    expect(screen.getByRole('tab', { name: /Taxonomies\s*1/ })).toBeTruthy();
    await select('Customer');
    expect(screen.getByRole('heading', { name: 'Customer' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Icon' })).toBeNull();
  });

  it('accepts one type and bulk-accepts every open suggestion of a kind', async () => {
    mount();
    await select('Customer');
    const detail = screen.getByRole('heading', { name: 'Customer' }).closest('.ont-detail') as HTMLElement;
    fireEvent.click(within(detail).getAllByRole('button', { name: 'Accept' })[0]);
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/api/ontology/admin/workspaces/sales/draft/decisions',
      { kind: 'type', keys: ['customer'], decision: 'ACCEPTED' }, { headers: {} }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept 1 types' }));
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/api/ontology/admin/workspaces/sales/draft/decisions',
      { kind: 'type', keys: ['customer'], decision: 'ACCEPTED' }, { headers: {} }));
  });

  it('picks the icon from the library and binds an action to a workflow', async () => {
    mount();
    await select('Customer');
    fireEvent.click(screen.getByRole('button', { name: 'Icon' }));
    fireEvent.click(within(screen.getByRole('listbox', { name: 'Icon' })).getByRole('option', { name: /Machine/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add action' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(http.put).toHaveBeenCalled());
    const saved = http.put.mock.calls[0][1].objectTypes[0];
    expect(saved.icon).toBe('machine');
    expect(saved.actions).toEqual([{ label: 'Notify owner', workflow: 'Notify owner' }]);
  });

  it('saves edits before publishing and shows why publishing was refused', async () => {
    http.post.mockImplementation((url: string) =>
      url.endsWith('/publish') ? Promise.reject({ response: { data: { errors: ["Object type 'customer': dataset 'x' not found"] } } }) : Promise.resolve({ data: {} }));
    mount();
    await select('Customer');
    fireEvent.change(screen.getByLabelText('Plural'), { target: { value: 'Clients' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', "Object type 'customer': dataset 'x' not found");
    expect(http.put.mock.calls[0][0]).toBe('/api/ontology/admin/workspaces/sales/draft');
    expect(http.put.mock.calls[0][1].objectTypes[0].plural).toBe('Clients');
  });

  it('reviews unmapped values of a classified property and adds one as a synonym', async () => {
    mount();
    await select('Customer');
    fireEvent.click(screen.getByRole('button', { name: 'Values' }));
    expect(await screen.findByText('segment: 1 mapped, 1 unmapped')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Concept for Prem.'), { target: { value: 'premium' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add as synonym' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(http.put).toHaveBeenCalled());
    expect(http.put.mock.calls[0][1].taxonomies[0].concepts[1].altLabels).toEqual(['Prem.']);
  });

  it('creates a taxonomy with a concept', async () => {
    mount();
    fireEvent.click(await screen.findByRole('tab', { name: /Taxonomies/ }));
    fireEvent.click(screen.getAllByRole('button', { name: 'New taxonomy' })[0]);
    fireEvent.change(screen.getByLabelText('New concept'), { target: { value: 'High risk' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add concept' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(http.put).toHaveBeenCalled());
    const created = http.put.mock.calls[0][1].taxonomies[1];
    expect(created.name).toBe('New taxonomy');
    expect(created.concepts).toEqual([{ code: 'high-risk', label: 'High risk', altLabels: [], parent: null }]);
  });

  it('links back to the workspace settings, starts a detection, adds the navigation entry and compares two versions', async () => {
    http.post.mockImplementation((url: string) =>
      url.endsWith('/detections') ? Promise.resolve({ data: { id: 'j1', state: 'RUNNING', dataSourceName: 'shop', phase: 'catalog', queries: 0 } })
        : url.endsWith('/navigation') ? Promise.resolve({ data: [{ title: 'Objects', path: '/objects?workspace=sales', icon: 'Search', present: true }] })
          : Promise.resolve({ data: {} }));
    mount();
    await screen.findByRole('option', { name: 'shop' });
    expect(screen.getByRole('link', { name: 'Workspace settings' }).getAttribute('href')).toBe('/workspaces/sales/settings?tab=content');
    fireEvent.click(screen.getByRole('button', { name: 'Detect' }));
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/api/ontology/admin/workspaces/sales/detections', { dataSourceId: 3 }, { headers: {} }));
    expect(await screen.findByText(/shop: 5 tables · new 4 types, 3 relations, 2 taxonomies, 1 is-a, 1 events/, {}, { timeout: 3000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add Objects to navigation' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Add Objects to navigation' })).toBeNull());
    fireEvent.click(screen.getByRole('tab', { name: /Versions/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Changes' }));
    expect(await screen.findByText('Segments')).toBeTruthy();
    expect(http.get).toHaveBeenCalledWith('/api/ontology/admin/workspaces/sales/versions/1/diff/2', { headers: {} });
    fireEvent.click(screen.getByRole('button', { name: 'Publish again' }));
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/api/ontology/admin/workspaces/sales/versions/1/activate', {}, { headers: {} }));
  });
});
