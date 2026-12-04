import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { IntegrationConnectors, labelText, mergeImported, toDraftOperation, toServerOperation } from '../IntegrationConnectors';

// The French texts this test reads: in the product they come from the database
// seed, here from a test instance. English needs no rows - the defaults are English.
const FR: Record<string, string> = {
  'common.edit': 'Modifier',
  'common.save': 'Enregistrer',
  'serviceIntegrations.addToEditor': "Reprendre dans l'éditeur",
  'serviceIntegrations.form': 'Formulaire',
  'serviceIntegrations.importOpenapi': 'Importer depuis OpenAPI',
  'serviceIntegrations.imported': '{{number}} opération(s) reprise(s) - veuillez vérifier et enregistrer.',
  'serviceIntegrations.kind': "Type d'opération",
  'serviceIntegrations.openapiDocument': 'Document OpenAPI',
  'serviceIntegrations.operationsJson': 'Opérations en JSON',
  'serviceIntegrations.policy': 'Règle de cette installation : {{mode}}',
  'serviceIntegrations.policyInternal': 'cibles internes au cluster uniquement',
  'serviceIntegrations.responseChecks': 'Contrôles de réponse (JSON)',
  'serviceIntegrations.responseChecksHelp':
    'JSON Pointer → valeur attendue, p. ex. {"/status":"READY","/has_more":false}. Seules les réponses conformes fournissent des données. Vide = aucun contrôle.',
  'serviceIntegrations.saved': 'Enregistré (révision {{revision}}). Les opérations sont immédiatement disponibles dans le Builder et les workflows.',
  'serviceIntegrations.serviceConnection': 'Connexion de service',
  'serviceIntegrations.technicalName': 'Nom (technique)',
  'serviceIntegrations.test': 'Tester',
  'serviceConnections.typed.add': 'Créer un connecteur',
  'serviceConnections.typed.identifier': 'Identifiant',
  'connectorAdmin.invalidResponseChecks':
    'Contrôles de réponse : saisir un objet JSON avec des JSON Pointers (vides ou commençant par /) et du texte, un nombre, true/false ou null comme valeur attendue.',
  'connectorAdmin.policyDenied': "L'adresse de la connexion de service n'est pas autorisée par la règle de cette installation.",
  'props.common.preview': 'Aperçu'
};
const i18n = createInstance();
i18n.init({
  lng: 'en',
  fallbackLng: 'en',
  initImmediate: false,
  interpolation: { escapeValue: false },
  resources: { fr: { translation: FR }, en: { translation: {} } }
});
const renderPage = (language: string) =>
  render(
    <I18nextProvider i18n={i18n}>
      <IntegrationConnectors language={language} />
    </I18nextProvider>
  );

const confirmMock = vi.hoisted(() => vi.fn(async () => true));
const authMock = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({ Authorization: 'Bearer x' }) }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => authMock }));
vi.mock('../../../context/ConfirmContext', () => ({ useConfirm: () => confirmMock }));

const EXPERIMENTS = {
  id: 'experiments',
  kind: 'READ',
  label: 'Experiments',
  path: '/api/experiments/search',
  query: { max_results: '{maxResults}' },
  params: [{ name: 'maxResults', required: false, pattern: '[0-9]{1,3}' }],
  rows: '/experiments',
  columns: [
    { name: 'name', pointer: '/name', type: 'string' },
    { name: 'created', pointer: '/creation_time', type: 'timestamp' }
  ]
};
const RESPONSE_CHECKS = { '/schema': 'observation-read/v1', '/availability': 'AVAILABLE', '/has_more': false, '/coverage/complete_for_query': true };
const DEFINITION = {
  targetRef: 'tracker',
  uuid: 'u',
  connector: 'rest',
  label: 'Tracker',
  serviceConnection: 'tracker-internal',
  operations: [EXPERIMENTS],
  readRoles: ['USER'],
  writeRoles: [],
  active: true,
  revision: 2,
  updatedBy: 'a',
  updatedAt: ''
};
const CONNECTOR_TYPES = [
  { id: 'rest', label: 'REST (JSON)', authModes: ['NONE'], fixedOperations: [] },
  {
    id: 'scheduler',
    label: 'Scheduler (API v2)',
    authModes: ['BASIC'],
    fixedOperations: [
      { id: 'jobs', kind: 'READ', label: 'Jobs' },
      { id: 'job-runs', kind: 'READ', label: 'Runs of a job' },
      { id: 'trigger-job-run', kind: 'WRITE', label: 'Trigger job run' }
    ]
  }
];
const PREVIEW = {
  title: 'Tickets',
  version: '2',
  basePath: '/api/v2',
  warnings: ['Paths are prefixed with /api/v2 from the first server entry'],
  operations: [
    {
      id: 'list-tickets',
      kind: 'READ',
      method: 'GET',
      path: '/api/v2/tickets',
      summary: 'List tickets',
      importable: true,
      warnings: [],
      operation: {
        id: 'list-tickets',
        kind: 'READ',
        method: 'GET',
        path: '/api/v2/tickets',
        rows: '/items',
        columns: [{ name: 'key', pointer: '/key', type: 'string' }]
      }
    },
    {
      id: 'odd',
      kind: 'READ',
      method: 'GET',
      path: '/odd',
      summary: '',
      importable: false,
      warnings: ['No columns could be derived'],
      operation: { id: 'odd', kind: 'READ', method: 'GET', path: '/odd', columns: [] }
    }
  ]
};
const CATALOGUE = {
  connectors: CONNECTOR_TYPES,
  targets: [
    { targetRef: 'tracker', connector: 'rest', label: 'Tracker', problem: null, source: 'PLATFORM', serviceConnection: 'tracker-internal', active: true }
  ],
  operations: [
    {
      id: 'connector.tracker.experiments',
      targetRef: 'tracker',
      kind: 'READ',
      label: 'Tracker – Experiments',
      params: [{ name: 'maxResults', required: false, label: 'maxResults' }]
    }
  ],
  policy: { allowExternal: false, allowHttpExternal: false, allowedHosts: [], deniedHosts: [], internalHosts: [] }
};
const requests: { url: string; init?: RequestInit }[] = [];

const reply = (status: number, body: unknown) => Promise.resolve({ ok: status < 400, status, json: async () => body });
beforeEach(() => {
  requests.length = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      requests.push({ url, init });
      if (url.endsWith('/api/connectors/definitions')) return reply(200, [DEFINITION]);
      if (url.endsWith('/api/connectors')) return reply(200, CATALOGUE);
      if (url.endsWith('/api/service-connections'))
        return reply(200, [
          { id: 1, name: 'tracker-internal', baseUrl: 'http://tracker:5000', authMode: 'NONE', active: true },
          { id: 2, name: 'public', baseUrl: 'https://api.example.com', authMode: 'BEARER', active: true }
        ]);
      if (url.includes('/api/connectors/definitions/') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        if (body.serviceConnection === 'public')
          return reply(403, { error: 'connectorAdmin.policyDenied', message: 'This installation only allows cluster-internal hosts' });
        return reply(200, { ...DEFINITION, ...body, targetRef: decodeURIComponent(url.split('/').pop()!), revision: 1 });
      }
      if (url.endsWith('/api/connectors/openapi/preview')) return reply(200, PREVIEW);
      if (url.endsWith('/api/connectors/test'))
        return reply(200, {
          operation: 'connector.tracker.experiments',
          columns: ['name', 'created'],
          rows: [{ name: 'csv-orders', created: '2026-08-03T09:03:28.986Z' }],
          hasMore: true
        });
      return reply(404, {});
    })
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('round-trips the REST operation schema through the form rows', () => {
  expect(toServerOperation(toDraftOperation(EXPERIMENTS))).toEqual({
    ...EXPERIMENTS,
    method: 'GET',
    label: 'Experiments',
    params: [{ name: 'maxResults', required: false, pattern: '[0-9]{1,3}' }]
  });
  const write = { id: 'create', kind: 'WRITE', method: 'POST', path: '/tickets', body: { summary: '{summary}' }, result: { key: '/key' } };
  expect(toServerOperation(toDraftOperation(write))).toEqual(write);
  expect(toServerOperation(toDraftOperation(EXPERIMENTS))).not.toHaveProperty('responseChecks');
});

it('preserves scalar response check types and omits them from write operations', () => {
  const checked = { ...EXPERIMENTS, responseChecks: { ...RESPONSE_CHECKS, '/count': 0, '/optional': null, '': true } };
  expect(toServerOperation(toDraftOperation(checked)).responseChecks).toEqual(checked.responseChecks);
  const write = { id: 'create', kind: 'WRITE', method: 'POST', path: '/tickets', body: { summary: '{summary}' } };
  expect(toServerOperation(toDraftOperation({ ...write, responseChecks: RESPONSE_CHECKS }))).toEqual(write);
  expect(toServerOperation({ ...toDraftOperation(checked), responseChecks: '  ' })).not.toHaveProperty('responseChecks');
});

it.each(['{', '[]', 'null', '{"status":true}', '{"/status":{"ready":true}}', '{"/status":[true]}', '{"/count":1e400}'])(
  'rejects invalid response checks without silently discarding them: %s',
  responseChecks => {
    expect(() => toServerOperation({ ...toDraftOperation(EXPERIMENTS), responseChecks })).toThrow('connectorAdmin.invalidResponseChecks');
  }
);

it('keeps response checks through saved JSON, form editing and a connector save', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(
    (await reply(200, [{ ...DEFINITION, operations: [{ ...EXPERIMENTS, responseChecks: RESPONSE_CHECKS }] }])) as Response
  );
  renderPage('fr');
  await screen.findByText('tracker-internal');
  fireEvent.click(screen.getByText('Modifier'));
  const checks = screen.getByRole('textbox', { name: 'Contrôles de réponse (JSON)' }) as HTMLTextAreaElement;
  expect(JSON.parse(checks.value)).toEqual(RESPONSE_CHECKS);
  expect(document.getElementById(checks.getAttribute('aria-describedby')!)?.textContent).toContain('Seules les réponses conformes');
  fireEvent.click(screen.getByRole('button', { name: 'JSON' }));
  const raw = screen.getByLabelText('Opérations en JSON') as HTMLTextAreaElement;
  const operations = JSON.parse(raw.value);
  expect(operations[0].responseChecks).toEqual(RESPONSE_CHECKS);
  operations[0].responseChecks['/count'] = 2;
  fireEvent.change(raw, { target: { value: JSON.stringify(operations) } });
  fireEvent.click(screen.getByRole('button', { name: 'Formulaire' }));
  const edited = { ...RESPONSE_CHECKS, '/count': 3, '/optional': null };
  fireEvent.change(screen.getByRole('textbox', { name: 'Contrôles de réponse (JSON)' }), { target: { value: JSON.stringify(edited) } });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Enregistré'));
  const saved = JSON.parse(String(requests.find(r => r.init?.method === 'PUT')!.init!.body));
  expect(saved.operations[0].responseChecks).toEqual(edited);
  expect(JSON.parse((screen.getByRole('textbox', { name: 'Contrôles de réponse (JSON)' }) as HTMLTextAreaElement).value)).toEqual(edited);
});

it('explains invalid checks before save or JSON switching and permits correction', async () => {
  renderPage('fr');
  await screen.findByText('tracker-internal');
  fireEvent.click(screen.getByText('Modifier'));
  const checks = screen.getByRole('textbox', { name: 'Contrôles de réponse (JSON)' });
  fireEvent.change(checks, { target: { value: '{"/status":[]}' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Contrôles de réponse : saisir un objet JSON');
  expect(requests.some(r => r.init?.method === 'PUT')).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'JSON' }));
  expect(screen.queryByLabelText('Opérations en JSON')).toBeNull();
  expect((checks as HTMLTextAreaElement).value).toBe('{"/status":[]}');
  fireEvent.change(checks, { target: { value: JSON.stringify(RESPONSE_CHECKS) } });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Enregistré'));
  fireEvent.change(screen.getByLabelText("Type d'opération"), { target: { value: 'WRITE' } });
  expect(screen.queryByRole('textbox', { name: 'Contrôles de réponse (JSON)' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() => expect(requests.filter(r => r.init?.method === 'PUT')).toHaveLength(2));
  const written = JSON.parse(String(requests.filter(r => r.init?.method === 'PUT').pop()!.init!.body));
  expect(written.operations[0]).not.toHaveProperty('responseChecks');
});

it('lists registrations with the installation policy and tests a saved read operation', async () => {
  renderPage('fr');
  expect(await screen.findByText('tracker-internal')).toBeTruthy();
  expect(screen.getByTestId('connector-policy').textContent).toContain('cibles internes au cluster uniquement');
  fireEvent.click(screen.getByText('Modifier'));
  const test = screen.getByLabelText('Tester');
  fireEvent.change(within(test).getAllByRole('combobox')[0], { target: { value: 'connector.tracker.experiments' } });
  fireEvent.click(within(test).getByRole('button', { name: 'Tester' }));
  expect(await screen.findByText('csv-orders')).toBeTruthy();
  const call = requests.find(r => r.url.endsWith('/api/connectors/test'))!;
  expect(JSON.parse(String(call.init!.body))).toEqual({ operation: 'connector.tracker.experiments', params: {}, limit: 10 });
});

it('saves a new connector by name with its service connection and explains a policy refusal', async () => {
  renderPage('fr');
  await screen.findByText('tracker-internal');
  fireEvent.click(screen.getByText('Créer un connecteur'));
  fireEvent.change(screen.getByLabelText('Nom (technique)'), { target: { value: 'tickets' } });
  fireEvent.change(screen.getByLabelText('Connexion de service'), { target: { value: 'public' } });
  fireEvent.change(screen.getByLabelText('Identifiant'), { target: { value: 'list' } });
  fireEvent.click(screen.getByText('Enregistrer'));
  expect((await screen.findByRole('status')).textContent).toContain('pas autorisée par la règle de cette installation');
  fireEvent.change(screen.getByLabelText('Connexion de service'), { target: { value: 'tracker-internal' } });
  fireEvent.click(screen.getByText('Enregistrer'));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Enregistré (révision 1)'));
  const put = requests.filter(r => r.init?.method === 'PUT').pop()!;
  expect(put.url).toBe('/api/connectors/definitions/tickets');
  const body = JSON.parse(String(put.init!.body));
  expect(body).toMatchObject({ connector: 'rest', serviceConnection: 'tracker-internal', expectedRevision: 0, readRoles: [], active: true });
  expect(body.operations[0]).toMatchObject({ id: 'list', kind: 'READ', method: 'GET', path: '/' });
  expect(JSON.stringify(body)).not.toContain('baseUrl');
});

it('merges imported operations without duplicating ids and drops the untouched blank row', () => {
  const blank = toDraftOperation({ id: '', kind: 'READ', path: '/', columns: [{ name: '' }] });
  const existing = toDraftOperation(EXPERIMENTS);
  const { operations, skipped } = mergeImported([existing, blank], [EXPERIMENTS, PREVIEW.operations[0].operation]);
  expect(operations.map(o => o.id)).toEqual(['experiments', 'list-tickets']);
  expect(skipped).toEqual(['experiments']);
});

it('imports operations from a pasted OpenAPI document into the editor before saving', async () => {
  renderPage('fr');
  await screen.findByText('tracker-internal');
  fireEvent.click(screen.getByText('Créer un connecteur'));
  fireEvent.change(screen.getByLabelText('Nom (technique)'), { target: { value: 'tickets' } });
  fireEvent.change(screen.getByLabelText('Connexion de service'), { target: { value: 'tracker-internal' } });
  fireEvent.click(screen.getByText('Importer depuis OpenAPI'));
  fireEvent.change(screen.getByLabelText('Document OpenAPI'), { target: { value: 'openapi: 3.0.0' } });
  fireEvent.click(screen.getByText('Aperçu'));
  expect(await screen.findByText('GET /api/v2/tickets')).toBeTruthy();
  expect((screen.getByLabelText('odd') as HTMLInputElement).disabled).toBe(true);
  const preview = requests.find(r => r.url.endsWith('/api/connectors/openapi/preview'))!;
  expect(JSON.parse(String(preview.init!.body))).toEqual({ spec: 'openapi: 3.0.0' });
  fireEvent.click(screen.getByText("Reprendre dans l'éditeur"));
  expect(screen.getByRole('status').textContent).toContain('1 opération(s) reprise(s)');
  expect((screen.getByLabelText('Identifiant') as HTMLInputElement).value).toBe('list-tickets');
  fireEvent.click(screen.getByText('Enregistrer'));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Enregistré'));
  const body = JSON.parse(String(requests.filter(r => r.init?.method === 'PUT').pop()!.init!.body));
  expect(body.operations).toEqual([
    { id: 'list-tickets', kind: 'READ', method: 'GET', path: '/api/v2/tickets', rows: '/items', columns: [{ name: 'key', pointer: '/key', type: 'string' }] }
  ]);
});

it('registers a scheduler connector by switching its own operations on', async () => {
  renderPage('en');
  await screen.findByText('tracker-internal');
  fireEvent.click(screen.getByText('Add connector'));
  fireEvent.change(screen.getByLabelText('Name (technical)'), { target: { value: 'scheduler-dev' } });
  fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'scheduler' } });
  fireEvent.change(screen.getByLabelText('Service connection'), { target: { value: 'tracker-internal' } });
  expect(screen.queryByText('Import from OpenAPI')).toBeNull();
  expect((screen.getByRole('checkbox', { name: /^Jobs/ }) as HTMLInputElement).checked).toBe(true);
  expect((screen.getByRole('checkbox', { name: /Trigger job run/ }) as HTMLInputElement).checked).toBe(false);
  fireEvent.click(screen.getByRole('checkbox', { name: /Trigger job run/ }));
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Saved'));
  const body = JSON.parse(String(requests.filter(r => r.init?.method === 'PUT').pop()!.init!.body));
  expect(body).toMatchObject({ connector: 'scheduler', operations: [{ id: 'jobs' }, { id: 'job-runs' }, { id: 'trigger-job-run' }] });
});

it("shows a label that is a translation key in the reader's language and plain text as written", () => {
  const t = ((key: string, options?: { defaultValue?: string }) => (key === 'connector.tracker.label' ? 'Suivi' : (options?.defaultValue ?? key))) as any;
  expect(labelText(t, 'connector.tracker.label')).toBe('Suivi');
  expect(labelText(t, 'connector.unknown.label')).toBe('connector.unknown.label');
  expect(labelText(t, 'Tracker (REST)')).toBe('Tracker (REST)');
  expect(labelText(t, 'Version 2.1 tracker')).toBe('Version 2.1 tracker');
});
