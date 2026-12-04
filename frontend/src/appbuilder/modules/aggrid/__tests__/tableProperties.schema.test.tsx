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

it('shows the explicit query aliases/computed fields in the real ColumnsSection, never unrelated dataset metadata', async () => {
  const fetch = vi.fn(async (url: string) =>
    response(url.endsWith('/columns/active') ? [{ name: 'dataset_only' }, { name: 'id' }] : { columns: names, rows: [row] })
  );
  vi.stubGlobal('fetch', fetch);
  const { props } = draw();
  for (const name of names) expect(await screen.findByText(name, { exact: true })).toBeVisible();
  expect(screen.queryByText('dataset_only', { exact: true })).not.toBeInTheDocument();
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0][0]).toBe('http://backend.test/api/datasets/9/query');
  expect(JSON.parse((fetch.mock.calls[0] as any)[1].body)).toEqual({ query: `SELECT * FROM (\n${query}\n) AS column_preview\nLIMIT 1`, limit: 1 });
  expect(screen.queryByText('id', { exact: true })).not.toBeInTheDocument();
  expect(props.onUpdateComponent).not.toHaveBeenCalled();
});

it('keeps object-metadata aliases and their order for a zero-row query result', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      response(
        url.endsWith('/columns/active')
          ? [{ name: 'dataset_only' }]
          : {
              columns: names.map(name => ({ name })),
              rows: []
            }
      )
    )
  );
  draw();
  for (const name of names) expect(await screen.findByText(name, { exact: true })).toBeVisible();
  const text = document.body.textContent!;
  expect(names.map(name => text.indexOf(name))).toEqual([...names.map(name => text.indexOf(name))].sort((a, b) => a - b));
  expect(screen.queryByText('dataset_only', { exact: true })).not.toBeInTheDocument();
});

it('ignores a late successful response and late failure from previous source/query inputs', async () => {
  const old = deferred(),
    failure = deferred();
  const fetch = vi.fn(async (url: string, options?: any) => {
    if (url.endsWith('/columns/active')) return response([{ name: 'dataset_only' }]);
    const sql = JSON.parse(options.body).query;
    if (sql.includes('SELECT old_alias FROM previous')) return old.promise;
    if (sql.includes('SELECT failing_alias FROM previous')) return failure.promise;
    return response({ columns: ['current_alias'], rows: [] });
  });
  vi.stubGlobal('fetch', fetch);
  const view = draw(widget({ properties: { query: 'SELECT old_alias FROM previous' } }));
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  view.props.component = widget({ dataset: '10', properties: { query: 'SELECT failing_alias FROM previous' } });
  view.refresh();
  view.props.component = widget({ dataset: '11', properties: { query: 'SELECT current_alias FROM current' } });
  view.refresh();
  expect(await screen.findByText('current_alias', { exact: true })).toBeVisible();
  await act(async () => {
    old.resolve(response({ columns: ['old_alias'], rows: [] }));
    failure.resolve(response({}, false));
  });
  expect(await screen.findByText('current_alias', { exact: true })).toBeVisible();
  expect(screen.queryByText('old_alias', { exact: true })).not.toBeInTheDocument();
  expect(screen.queryByText(/Server returned status: 500/)).not.toBeInTheDocument();
});

it('does not probe again for theme/formatting/callback changes, but probes a changed query and dataset exactly once', async () => {
  const fetch = vi.fn(async (url: string) => response(url.endsWith('/columns/active') ? [{ name: 'dataset_only' }] : { columns: ['TicketAlias'], rows: [] }));
  vi.stubGlobal('fetch', fetch);
  const view = draw();
  expect(await screen.findByText('TicketAlias', { exact: true })).toBeVisible();
  const baseline = fetch.mock.calls.length;
  view.props.component = {
    ...view.props.component,
    properties: { ...view.props.component.properties, theme: 'new-theme', columnConfigs: '{"TicketAlias":{"title":"Case"}}' }
  };
  view.props.onUpdateComponent = vi.fn();
  view.refresh();
  await act(async () => {});
  expect(fetch).toHaveBeenCalledTimes(baseline);
  view.props.component = { ...view.props.component, dataset: '10', properties: { ...view.props.component.properties, query: query + ' WHERE true' } };
  view.refresh();
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(baseline + 1));
});

it('uses only dataset metadata when no explicit query exists and does not generate SQL or mutate the widget on open', async () => {
  const fetch = vi.fn(async () => response([{ name: 'metadata_field', type: 'text' }]));
  vi.stubGlobal('fetch', fetch);
  const { props } = draw(widget({ properties: { columnConfigs: '{}' } }));
  expect(await screen.findByText('metadata_field', { exact: true })).toBeVisible();
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0][0]).toBe('http://backend.test/api/datasets/9/columns/active');
  expect(props.onUpdateComponent).not.toHaveBeenCalled();
});

it('does not silently fall back to dataset schema when an explicit query has no result metadata or rows', async () => {
  const fetch = vi.fn(async (url: string) => response(url.endsWith('/columns/active') ? [{ name: 'dataset_only' }] : { rows: [] }));
  vi.stubGlobal('fetch', fetch);
  draw();
  expect(await screen.findByText('No columns found in the result data.', { exact: true })).toBeVisible();
  expect(screen.queryByText('dataset_only', { exact: true })).not.toBeInTheDocument();
  expect(fetch).toHaveBeenCalledOnce();
});

it('opens a propertyless legacy widget without silently writing defaults or generating SQL', async () => {
  const fetch = vi.fn(async () => response([{ name: 'metadata_field', type: 'text' }]));
  vi.stubGlobal('fetch', fetch);
  const { props } = draw(widget({ properties: undefined }));
  expect(await screen.findByText('metadata_field', { exact: true })).toBeVisible();
  expect(props.onUpdateComponent).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0][0]).toContain('/columns/active');
});

it('reads zero-row metadata of an external data source with a bounded comment-safe query probe', async () => {
  const fetch = vi.fn(async (url: string) =>
    response(
      url.endsWith('/api/datasources') ? [{ id: 4, externalDatabaseName: 'service-a' }] : { rows: [], columns: ['Priority Alias', 'TicketID'], rowCount: 0 }
    )
  );
  vi.stubGlobal('fetch', fetch);
  draw(
    widget({
      dataset: undefined,
      dataSource: 'service-a',
      properties: { query: 'SELECT priority AS "Priority Alias", id AS TicketID FROM source -- trailing comment' }
    })
  );
  expect(await screen.findByText('Priority Alias', { exact: true })).toBeVisible();
  expect(screen.getByText('TicketID', { exact: true })).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1][0]).toBe('http://backend.test/api/workbench/4/query');
  const body = JSON.parse((fetch.mock.calls[1] as any)[1].body);
  expect(body.sql).toContain('-- trailing comment\n) AS column_preview\nLIMIT 1');
});

it('does not let an old request clear the loading state of a newer query', async () => {
  const old = deferred(),
    current = deferred();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, options: any) => (JSON.parse(options.body).query.includes('old_alias') ? old.promise : current.promise))
  );
  const view = draw(widget({ properties: { query: 'SELECT old_alias FROM old_source' } }));
  view.props.component = widget({ properties: { query: 'SELECT current_alias FROM current_source' } });
  view.refresh();
  await act(async () => old.resolve(response({ columns: ['old_alias'], rows: [] })));
  expect(screen.getByText('Loading columns...', { exact: true })).toBeVisible();
  expect(screen.queryByText('old_alias', { exact: true })).not.toBeInTheDocument();
  await act(async () => current.resolve(response({ columns: ['current_alias'], rows: [] })));
  expect(await screen.findByText('current_alias', { exact: true })).toBeVisible();
  expect(screen.queryByText('Loading columns...', { exact: true })).not.toBeInTheDocument();
});

it('rejects stale external data source schemas when only the source changes', async () => {
  const old = deferred();
  const fetch = vi.fn(async (url: string) =>
    url.endsWith('/api/datasources')
      ? response([
          { id: 1, externalDatabaseName: 'service-a' },
          { id: 2, externalDatabaseName: 'service-b' }
        ])
      : url.includes('/workbench/1/')
        ? old.promise
        : response({ columns: ['CurrentAlias'], rows: [] })
  );
  vi.stubGlobal('fetch', fetch);
  const view = draw(widget({ dataset: undefined, dataSource: 'service-a' }));
  view.props.component = { ...view.props.component, dataSource: 'service-b' };
  view.refresh();
  expect(await screen.findByText('CurrentAlias', { exact: true })).toBeVisible();
  await act(async () => old.resolve(response({ columns: ['StaleAlias'], rows: [] })));
  expect(screen.getByText('CurrentAlias', { exact: true })).toBeVisible();
  expect(screen.queryByText('StaleAlias', { exact: true })).not.toBeInTheDocument();
  expect(fetch.mock.calls.filter(call => String(call[0]).includes('/workbench/'))).toHaveLength(2);
});

it('keeps saved column settings provisionally editable when page context is unresolved, without executing SQL or writing on open', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  (window as any).appBuilderPageParams = {};
  const config = { saved_alias: { field: 'saved_alias', width: '200', title: 'Saved label' } };
  const { props } = draw(widget({ properties: { query: 'SELECT amount FROM orders WHERE id = ${param.event_id}', columnConfigs: JSON.stringify(config) } }));
  expect(await screen.findByText('saved_alias', { exact: true })).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Saved column configuration (provisional)');
  expect(screen.getByRole('status')).toHaveTextContent('Required query context is missing.');
  expect(fetch).not.toHaveBeenCalled();
  expect(props.onUpdateComponent).not.toHaveBeenCalled();
  fireEvent.click(screen.getByTitle('Hide the column'));
  expect(JSON.parse(props.onUpdateComponent.mock.calls[0][2].properties.columnConfigs)).toEqual({
    saved_alias: { ...config.saved_alias, hidden: true }
  });
  delete (window as any).appBuilderPageParams;
});

it('keeps saved configuration editable with the query error visible, never substitutes dataset metadata after failure', async () => {
  const fetch = vi.fn(async () => response({}, false));
  vi.stubGlobal('fetch', fetch);
  draw();
  expect(await screen.findByText('id', { exact: true })).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Saved column configuration (provisional)');
  expect(screen.getByRole('status')).toHaveTextContent('Server returned status: 500');
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0][0]).toContain('/query');
});

it('bounds even a page query with its own larger LIMIT to one outer result row without changing the draft', async () => {
  const fetch = vi.fn(async () => response({ columns: ['Alias'], rows: [] }));
  vi.stubGlobal('fetch', fetch);
  const own = 'SELECT id AS Alias FROM source LIMIT 1000';
  const { props } = draw(widget({ properties: { query: own } }));
  expect(await screen.findByText('Alias', { exact: true })).toBeVisible();
  expect(JSON.parse((fetch.mock.calls[0] as any)[1].body)).toEqual({ query: `SELECT * FROM (\n${own}\n) AS column_preview\nLIMIT 1`, limit: 1 });
  expect(props.onUpdateComponent).not.toHaveBeenCalled();
});

it('respects a named page query and reads its loaded hook data without executing ignored widget SQL or the provider again', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const data = [{ NamedAlias: 'synthetic', is_open: true }];
  Object.assign(named, { data, row: data[0], exists: true });
  draw(widget({ properties: { queryName: 'owned_cases', query: 'SELECT obsolete FROM ignored_source', columnConfigs: '{"saved_only":{}}' } }));
  expect(await screen.findByText('NamedAlias', { exact: true })).toBeVisible();
  expect(screen.getByText('is_open', { exact: true })).toBeVisible();
  expect(screen.queryByText('saved_only', { exact: true })).not.toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
  expect(named.run).not.toHaveBeenCalled();
});

it('keeps saved fields explicitly provisional when a named query has no loaded result schema', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  Object.assign(named, { exists: true, data: [], row: null });
  const { props } = draw(
    widget({ properties: { queryName: 'empty_cases', query: 'SELECT obsolete FROM ignored_source', columnConfigs: '{"saved_alias":{"width":"180"}}' } })
  );
  expect(await screen.findByText('saved_alias', { exact: true })).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Saved column configuration (provisional)');
  expect(fetch).not.toHaveBeenCalled();
  expect(named.run).not.toHaveBeenCalled();
  expect(props.onUpdateComponent).not.toHaveBeenCalled();
});

it.each([
  {
    kind: 'unresolved',
    query: 'SELECT id FROM source WHERE id = ${param.missing}',
    english: 'Required query context is missing.',
    french: 'Le contexte de requête requis est manquant.',
    calls: 0
  },
  { kind: 'missingSource', query: '', english: 'No dataset, data source or query defined.', french: 'Aucune source de données ni requête définie.', calls: 0 },
  {
    kind: 'empty',
    query: 'SELECT id FROM source',
    english: 'No columns found in the result data.',
    french: 'Aucune colonne trouvée dans les données du résultat.',
    calls: 1
  },
  {
    kind: 'http',
    query: 'SELECT id FROM source',
    english: 'The columns could not be loaded: Server returned status: 500',
    french: 'Erreur lors du chargement des colonnes : Statut du serveur : 500',
    calls: 1
  }
])('retranslates the $kind probe error without another SQL request or draft write', async ({ kind, query, english, french, calls }) => {
  const fetch = vi.fn(async () => response({ rows: [] }, kind !== 'http'));
  vi.stubGlobal('fetch', fetch);
  (window as any).appBuilderPageParams = {};
  try {
    const view = draw(widget({ dataset: kind === 'missingSource' ? undefined : '9', properties: { query, columnConfigs: '{"saved_alias":{"width":"180"}}' } }));
    expect(await screen.findByRole('status')).toHaveTextContent(english);
    expect(fetch).toHaveBeenCalledTimes(calls);
    locale.language = 'fr';
    view.refresh();
    expect(screen.getByRole('status')).toHaveTextContent('Configuration des colonnes enregistrée (provisoire)');
    expect(screen.getByRole('status')).toHaveTextContent(french);
    expect(screen.getByRole('status')).not.toHaveTextContent(english);
    await act(async () => {});
    expect(fetch).toHaveBeenCalledTimes(calls);
    expect(view.props.onUpdateComponent).not.toHaveBeenCalled();
  } finally {
    delete (window as any).appBuilderPageParams;
  }
});

it('debounces only metadata probes while retaining the newest authored SQL synchronously', async () => {
  const fetch = vi.fn(async () => response({ columns: ['TicketAlias'], rows: [] }));
  vi.stubGlobal('fetch', fetch);
  const view = draw();
  expect(await screen.findByText('TicketAlias', { exact: true })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'General', exact: true }));
  vi.useFakeTimers();
  const baseline = fetch.mock.calls.length;
  for (const suffix of [' WHERE 1=1', ' WHERE 2=2', ' WHERE 3=3']) {
    view.props.component = { ...view.props.component, properties: { ...view.props.component.properties, query: query + suffix } };
    view.refresh();
    act(() => vi.advanceTimersByTime(100));
    expect(fetch).toHaveBeenCalledTimes(baseline);
    expect(screen.getByPlaceholderText('Optional: SELECT * FROM table WHERE condition')).toHaveValue(query + suffix);
  }
  await act(async () => vi.advanceTimersByTime(500));
  expect(fetch).toHaveBeenCalledTimes(baseline + 1);
  expect(JSON.parse((fetch.mock.calls.at(-1) as any)[1].body).query).toContain('WHERE 3=3');
});

it('renders and searches translated column labels without replacing their editable translation key', async () => {
  locale.language = 'fr';
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => response({ columns: ['TicketAlias', 'other'], rows: [] }))
  );
  draw(widget({ properties: { query, columnConfigs: JSON.stringify({ TicketAlias: { field: 'TicketAlias', title: 't:test.caseLabel' } }) } }));
  expect(await screen.findByText('→ Numéro de dossier', { exact: true })).toBeVisible();
  fireEvent.change(screen.getByPlaceholderText('Search columns...'), { target: { value: 'Numéro de dossier' } });
  expect(screen.getByText('TicketAlias', { exact: true })).toBeVisible();
  expect(screen.queryByText('other', { exact: true })).toBeNull();
});
