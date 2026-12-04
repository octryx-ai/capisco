import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PageQueriesSection } from '../PageQueriesSection';
import { resetProviderCatalogue } from '../ProviderQueryEditor';
import { useAppBuilderStore } from '../../../store';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o?: any) => o?.defaultValue ?? _k, i18n: { language: 'en' } }) }));
// SQL, Cypher and the source kind are edited by administrators only (widget editor)
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ hasRole: (r: string) => r === 'ADMIN' }) }));

const catalogue = [
  { id: 'k8s.deployments', label: 'Kubernetes – deployments', description: 'Live status', available: true, unavailableReason: null,
    columns: [{ name: 'name', type: 'string' }, { name: 'status', type: 'string' }],
    params: [{ name: 'namespace', type: 'string', required: false, label: 'Namespace', options: ['analytics'] },
             { name: 'name', type: 'string', required: false, label: 'Name', options: null }], minRefreshMs: 5000 },
  { id: 'k8s.conditions', label: 'Kubernetes – conditions', available: false, unavailableReason: 'No Kubernetes identity configured',
    columns: [], params: [] }
];

beforeEach(() => {
  resetProviderCatalogue();
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).endsWith('/api/page-providers')
    ? { ok: true, json: async () => catalogue } : { ok: true, json: async () => [] })));
});
afterEach(() => { cleanup(); useAppBuilderStore.getState().resetPageQueries(); vi.unstubAllGlobals(); });

it('switches a query to a data provider, fills declared params and keeps them through save/reload', async () => {
  useAppBuilderStore.getState().setPageQueries([{ name: 'models', datasetId: 7, sql: '' }]);
  const ui = render(<PageQueriesSection datasets={[]} />);
  fireEvent.click(screen.getByText('models'));
  fireEvent.change(screen.getByLabelText('Source'), { target: { value: 'provider' } });
  await waitFor(() => expect(screen.getByRole('option', { name: 'Kubernetes – deployments' })).toBeInTheDocument());
  expect(screen.getByRole('option', { name: /Kubernetes – conditions \(unavailable\)/ })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Data provider'), { target: { value: 'k8s.deployments' } });
  fireEvent.change(screen.getByLabelText('Namespace'), { target: { value: 'analytics' } });
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: '${filter.model}' } });
  fireEvent.change(screen.getByLabelText(/Refresh automatically/), { target: { value: '30' } });
  expect(screen.getByText('name, status')).toBeInTheDocument();
  expect(screen.queryByText('SQL')).not.toBeInTheDocument();

  const saved = JSON.stringify(Object.values(useAppBuilderStore.getState().pageQueries));
  expect(JSON.parse(saved)[0]).toMatchObject({ kind: 'provider', providerId: 'k8s.deployments',
    params: { namespace: 'analytics', name: '${filter.model}' }, refreshIntervalMs: 30000 });
  ui.unmount();
  useAppBuilderStore.getState().resetPageQueries();
  useAppBuilderStore.getState().setPageQueries(JSON.parse(saved));
  render(<PageQueriesSection datasets={[]} />);
  fireEvent.click(screen.getByText('models'));
  await waitFor(() => expect(screen.getByLabelText('Namespace')).toHaveValue('analytics'));
  expect(screen.getByText(/Runs again on:/).textContent).toContain('filters');
  expect(screen.getByTitle('Run query now')).not.toBeDisabled();
});

it('shows the unavailable reason of a provider and switching back to SQL drops provider fields', async () => {
  useAppBuilderStore.getState().setPageQueries([{ name: 'cond', kind: 'provider', providerId: 'k8s.conditions', datasetId: '', sql: '', params: {} }]);
  render(<PageQueriesSection datasets={[]} />);
  fireEvent.click(screen.getByText('cond'));
  await waitFor(() => expect(screen.getByText('No Kubernetes identity configured')).toBeInTheDocument());
  fireEvent.change(screen.getByLabelText('Source'), { target: { value: 'sql' } });
  const def = useAppBuilderStore.getState().pageQueries.cond;
  expect(def.kind).toBeUndefined();
  expect(def.providerId).toBeUndefined();
  expect(def.params).toBeUndefined();
});
