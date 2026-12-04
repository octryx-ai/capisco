import React, { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TableProperties } from '../properties/TableProperties';
import { GeneralSection } from '../properties/sections/GeneralSection';

const locale = vi.hoisted(() => ({
  language: 'en',
  french: {
    'test.caseLabel': 'Numéro de dossier',
    'props.table.savedColumnsProvisional': 'Configuration des colonnes enregistrée (provisoire)',
    'props.table.unresolvedProbe': 'Le contexte de requête requis est manquant.',
    'props.table.noDatasetOrQuery': 'Aucune source de données ni requête définie.',
    'props.table.noColumnsInResult': 'Aucune colonne trouvée dans les données du résultat.',
    'props.table.columnLoadErrorDetail': 'Erreur lors du chargement des colonnes : {{message}}',
    'editor.serverStatus': 'Statut du serveur : {{status}}'
  } as Record<string, string>
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options: any = {}) =>
      String((locale.language === 'fr' ? locale.french[key] : undefined) ?? options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) =>
        String(options[name] ?? '')
      )
  })
}));
vi.mock('../../../utils/backend', () => ({ getBackendUrl: () => 'http://backend.test', getAuthHeaders: () => ({ 'Content-Type': 'application/json' }) }));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../services/MappingListService', () => ({ default: { getAllMappingLists: vi.fn().mockResolvedValue([]) }, setAuthContext: vi.fn() }));
const named = vi.hoisted(() => ({ data: [] as any[], row: null as any, exists: false, loading: false, error: null, run: vi.fn() }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQueryNames: () => [], usePageQuery: () => named }));
vi.mock('../properties/components/LinkColumnsEditor', () => ({ LinkColumnsEditor: () => null }));
vi.mock('../properties/sections/AgGridOptionsSection', () => ({ AgGridOptionsSection: () => null }));
vi.mock('../properties/sections/ActionColumnsSection', () => ({ ActionColumnsSection: () => null }));
vi.mock('../properties/sections/FiltersSection', () => ({ FiltersSection: () => null }));
vi.mock('../properties/sections/PaginationSection', () => ({ PaginationSection: () => null }));
vi.mock('../properties/sections/ActionBarSection', () => ({ ActionBarSection: () => null }));

const query = 'SELECT c.id AS "TicketAlias", c.status = 0 AS is_open, c.owner IS NULL AS is_unassigned, c.due < NOW() AS is_overdue FROM tickets c';
const names = ['TicketAlias', 'is_open', 'is_unassigned', 'is_overdue'];
const row = { TicketAlias: 1, is_open: true, is_unassigned: false, is_overdue: false };
const response = (body: any, ok = true): any => ({ ok, status: ok ? 200 : 500, json: async () => body });
const deferred = () => {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>(done => {
    resolve = done;
  });
  return { promise, resolve };
};
const widget = (patch: any = {}) => ({ id: 'grid', type: 'aggrid', dataset: '9', properties: { query, columnConfigs: '{"id":{"field":"id"}}' }, ...patch });
const draw = (component = widget()) => {
  const props = { component, containerId: 'parent', onUpdateComponent: vi.fn(), dataSources: [], datasets: [] };
  const view = render(<TableProperties {...props} />);
  return { ...view, props, refresh: () => view.rerender(<TableProperties {...props} />) };
};
// Sections remember their open state per viewer; every test starts from the defaults.
afterEach(() => {
  window.localStorage.clear();
  locale.language = 'en';
  vi.unstubAllGlobals();
  vi.useRealTimers();
  Object.assign(named, { data: [], row: null, exists: false, loading: false, error: null });
  named.run.mockClear();
});

/** The table panel's own-query editing: dataset selection, authored SQL and late dataset-definition answers. */
const editable = (initial = widget({ properties: { query: '', pageSize: '25' } })) => {
  const writes = vi.fn();
  let replace!: (component: any) => void;
  function Harness() {
    const [component, setComponent] = useState(initial);
    replace = setComponent;
    return (
      <TableProperties
        component={component}
        containerId="parent"
        datasets={[
          { id: '9', name: 'Old dataset' },
          { id: '10', name: 'New dataset' }
        ]}
        onUpdateComponent={(id, parent, updates) => {
          writes(id, parent, updates);
          setComponent(before => ({ ...before, ...updates }));
        }}
      />
    );
  }
  const view = render(<Harness />);
  const selectDataset = () => {
    fireEvent.click(screen.getByRole('button', { name: 'General', exact: true }));
    const select = screen.getAllByRole('combobox').find(control => control.querySelector('option[value="10"]'))!;
    fireEvent.change(select, { target: { value: '10' } });
  };
  return { ...view, writes, selectDataset, replace: (component: any) => replace(component) };
};

it.each([
  [{ type: 'STATIC', tableName: 'owned_table' }, 'SELECT * FROM owned_table'],
  [{ type: 'VIRTUAL', query: 'SELECT original AS SavedAlias FROM owned_source', tableName: 'do_not_use' }, 'SELECT original AS SavedAlias FROM owned_source']
])('preserves explicit dataset-selection convenience from the actual saved definition, without duplicate starts (%j)', async (definition, expected) => {
  const fetch = vi.fn(async (url: string, options?: any) =>
    response(url.endsWith('/columns/active') ? [{ name: 'metadata_field' }] : options?.method === 'POST' ? { columns: ['SavedAlias'], rows: [] } : definition)
  );
  vi.stubGlobal('fetch', fetch);
  const view = editable();
  expect(await screen.findByText('metadata_field', { exact: true })).toBeVisible();
  view.selectDataset();
  await waitFor(() => expect(screen.getByPlaceholderText('Optional: SELECT * FROM table WHERE condition')).toHaveValue(expected));
  expect(view.writes).toHaveBeenCalledTimes(2);
  expect(view.writes.mock.calls[1][2].properties).toMatchObject({ query: expected, pageSize: '25' });
  expect(fetch.mock.calls.filter(call => call[0] === 'http://backend.test/api/datasets/10')).toHaveLength(1);
  await waitFor(() => expect(fetch.mock.calls.filter(call => (call as any)[1]?.method === 'POST')).toHaveLength(1));
});

it('keeps an authored own query on explicit dataset selection and never looks up a replacement definition', async () => {
  const fetch = vi.fn(async () => response({ columns: ['TicketAlias'], rows: [] }));
  vi.stubGlobal('fetch', fetch);
  const view = editable(widget());
  expect(await screen.findByText('TicketAlias', { exact: true })).toBeVisible();
  view.selectDataset();
  await act(async () => {});
  expect(view.writes).toHaveBeenCalledOnce();
  expect(fetch.mock.calls.every(call => String(call[0]).endsWith('/query'))).toBe(true);
});

it('does not invent SELECT * for an incomplete VIRTUAL definition', async () => {
  const fetch = vi.fn(async (url: string) =>
    response(url.endsWith('/columns/active') ? [{ name: 'metadata_field' }] : { type: 'VIRTUAL', tableName: 'not_a_virtual_query' })
  );
  vi.stubGlobal('fetch', fetch);
  const view = editable();
  expect(await screen.findByText('metadata_field', { exact: true })).toBeVisible();
  view.selectDataset();
  await act(async () => {});
  expect(view.writes).toHaveBeenCalledOnce();
  expect(fetch.mock.calls.filter(call => String(call[0]).endsWith('/query'))).toHaveLength(0);
});

it('rejects a late dataset-definition response after the user changes the authored query', async () => {
  const definition = deferred();
  const fetch = vi.fn(async (url: string, options?: any) =>
    url.endsWith('/columns/active')
      ? response([{ name: 'metadata_field' }])
      : options?.method === 'POST'
        ? response({ columns: ['Current'], rows: [] })
        : definition.promise
  );
  vi.stubGlobal('fetch', fetch);
  const view = editable();
  expect(await screen.findByText('metadata_field', { exact: true })).toBeVisible();
  view.selectDataset();
  act(() => view.replace(widget({ dataset: '10', properties: { query: 'SELECT Current FROM own_source' } })));
  await act(async () => {
    definition.resolve(response({ type: 'STATIC', tableName: 'obsolete_table' }));
  });
  expect(view.writes).toHaveBeenCalledOnce();
  expect(screen.getByPlaceholderText('Optional: SELECT * FROM table WHERE condition')).toHaveValue('SELECT Current FROM own_source');
});

it.each([{ id: 'another-widget' }, { dataset: '11' }, { dataSource: 'another-source' }])(
  'rejects late generated definitions after a widget/dataset/source switch (%j)',
  async patch => {
    const definition = deferred();
    const fetch = vi.fn(async (url: string) => (url.endsWith('/columns/active') ? response([{ name: 'metadata_field' }]) : definition.promise));
    vi.stubGlobal('fetch', fetch);
    const view = editable();
    expect(await screen.findByText('metadata_field', { exact: true })).toBeVisible();
    view.selectDataset();
    act(() => view.replace(widget({ dataset: '10', properties: { query: '' }, ...patch })));
    await act(async () => definition.resolve(response({ type: 'STATIC', tableName: 'obsolete_table' })));
    expect(view.writes).toHaveBeenCalledOnce();
    expect(fetch.mock.calls.filter(call => String(call[0]).endsWith('/query'))).toHaveLength(0);
  }
);

it('aborts discovery and rejects late definition writes after unmount', async () => {
  const definition = deferred();
  const fetch = vi.fn(async (url: string) => (url.endsWith('/columns/active') ? response([{ name: 'metadata_field' }]) : definition.promise));
  vi.stubGlobal('fetch', fetch);
  const view = editable();
  expect(await screen.findByText('metadata_field', { exact: true })).toBeVisible();
  view.selectDataset();
  const pending = fetch.mock.calls.find(call => call[0] === 'http://backend.test/api/datasets/10') as any;
  view.unmount();
  expect(pending[1].signal.aborted).toBe(true);
  await act(async () => {
    definition.resolve(response({ type: 'STATIC', tableName: 'obsolete_table' }));
  });
  expect(view.writes).toHaveBeenCalledOnce();
});

it('commits SQL immediately before a panel switch and has no delayed writes after a source switch or unmount', () => {
  vi.useFakeTimers();
  const props: any = {
    component: widget(),
    containerId: 'parent',
    onUpdateComponent: vi.fn(),
    fetchColumns: vi.fn(),
    isLoadingColumns: false,
    dataSources: [],
    datasets: [],
    columns: []
  };
  const view = render(<GeneralSection {...props} />);
  const editor = () => screen.getByPlaceholderText('Optional: SELECT * FROM table WHERE condition');
  fireEvent.change(editor(), { target: { value: 'SELECT draft FROM old_source' } });
  expect(props.onUpdateComponent).toHaveBeenCalledExactlyOnceWith('grid', 'parent', {
    properties: { ...props.component.properties, query: 'SELECT draft FROM old_source' }
  });
  props.onUpdateComponent.mockClear();
  props.component = widget({ id: 'another', dataset: '10', properties: { query: 'SELECT current FROM current_source' } });
  view.rerender(<GeneralSection {...props} />);
  expect(editor()).toHaveValue('SELECT current FROM current_source');
  act(() => vi.advanceTimersByTime(1100));
  expect(props.onUpdateComponent).not.toHaveBeenCalled();
  fireEvent.change(editor(), { target: { value: 'SELECT saved FROM current_source' } });
  expect(props.onUpdateComponent).toHaveBeenCalledExactlyOnceWith('another', 'parent', {
    properties: { query: 'SELECT saved FROM current_source' }
  });
  props.onUpdateComponent.mockClear();
  view.unmount();
  act(() => vi.advanceTimersByTime(1100));
  expect(props.onUpdateComponent).not.toHaveBeenCalled();
});
