import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useAppBuilderStore } from '../../../store';
import type { PageQueryDef } from '../../../store/slices/pageQuerySlice';
import { WidgetEditorDialog } from '../WidgetEditorDialog';
import { initialBuilderState } from '../../chartbuilder/init';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: any) => String(o?.defaultValue || key).replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => String(o?.[k] ?? '')),
    i18n: { language: 'en' }
  })
}));
const auth = vi.hoisted(() => ({ admin: true }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ hasRole: (r: string) => auth.admin && r === 'ADMIN' }) }));
vi.mock('../../chartbuilder/RowsGrid', () => ({ RowsGrid: () => <div data-testid="grid" /> }));

const fields = {
  datasetId: 45,
  name: 'Orders',
  chartable: true,
  defaultTimeColumn: 'created_at',
  dialect: 'CLICKHOUSE',
  fields: [
    {
      name: 'created_at',
      label: 'Received',
      type: 'time',
      personal: false,
      usage: { dimension: false, timeAxis: true, filterOps: ['between'], aggregates: ['min', 'max', 'count'] }
    },
    {
      name: 'tenant_alias',
      label: 'Tenant',
      type: 'text',
      personal: false,
      usage: { dimension: true, timeAxis: false, filterOps: ['=', 'in'], aggregates: ['count', 'count_distinct'] }
    },
    {
      name: 'customer_email',
      label: 'Customer e-mail',
      type: 'text',
      personal: true,
      usage: { dimension: false, timeAxis: false, filterOps: ['is null', 'is not null'], aggregates: ['count', 'count_distinct'] }
    }
  ],
  metrics: [{ name: 'cancellations', label: 'Cancellations', format: 'integer' }],
  capabilities: { grains: ['hour', 'day', 'week'] }
};
const preview = {
  columns: [
    { name: 'created_at', role: 'x' },
    { name: 'cancellations', role: 'metric', label: 'Cancellations' }
  ],
  rows: [{ created_at: '2026-11-01T00:00:00', cancellations: 3 }],
  rowCount: 1,
  truncated: false,
  executionTimeMs: 9
};
const PAGE_SQL =
  'SELECT formatDateTime(toStartOfInterval(__src."created_at", INTERVAL 1 DAY), \'%Y-%m-%dT%H:%i:%S\') AS "created_at",\n       COUNT(*) AS "cancellations"\nFROM tx AS __src\nGROUP BY toStartOfInterval(__src."created_at", INTERVAL 1 DAY)\nORDER BY "created_at" ASC\nLIMIT 10000';

const respond = (url: string) => {
  if (url.includes('/chart/datasets/45/fields')) return { ok: true, json: async () => fields };
  if (url.includes('/chart/preview')) return { ok: true, json: async () => preview };
  if (url.includes('/chart/explain')) return { ok: true, json: async () => ({ dialect: 'clickhouse', sql: 'SELECT 1', pageSql: PAGE_SQL, notes: [] }) };
  if (url.includes('/api/datasets/45/query'))
    return {
      ok: true,
      json: async () => ({ columns: ['created_at', 'cancellations'], rows: [{ created_at: '2026-11-01T00:00:00', cancellations: 3 }], executionTimeMs: 5 })
    };
  return { ok: false, status: 404, text: async () => '' };
};

let fetchMock: ReturnType<typeof vi.fn>;
const calls = (part: string) => fetchMock.mock.calls.filter(c => String(c[0]).includes(part));
const queries = () => useAppBuilderStore.getState().pageQueries;
const snapshot = () => JSON.stringify(Object.values(queries()));

const open = (component: any, onUpdate = vi.fn(), onClose = vi.fn()) => {
  render(<WidgetEditorDialog component={component} containerId="c1" onUpdateComponent={onUpdate} datasets={[{ id: 45, name: 'Orders' }]} onClose={onClose} />);
  return { onUpdate, onClose };
};

beforeEach(() => {
  auth.admin = true;
  (window as any).appBuilderPageId = 7;
  fetchMock = vi.fn(async (url: string) => respond(String(url)));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
  delete (window as any).appBuilderPageId;
  vi.unstubAllGlobals();
});

/** A page written by an agent or MCP: keys the editor does not know, numbers where the UI writes text. */
const LEGACY_SQL: PageQueryDef = {
  name: 'anaPeriod',
  datasetId: 45,
  sql: "SELECT '${filter.tenant}' AS period_text",
  runOnLoad: false,
  priority: 3,
  description: 'Reporting period',
  ...({ custom: { keep: true } } as any)
};

test('a legacy SQL tile opened and applied unchanged leaves the layout byte for byte', async () => {
  act(() => useAppBuilderStore.getState().setPageQueries([LEGACY_SQL]));
  const before = snapshot();
  const component = { id: 'w1', type: 'stat', content: 'Period', properties: { queryName: 'anaPeriod', valueField: 'period_text' } };
  const { onUpdate, onClose } = open(component);
  // administrators see the SQL as the page stores it
  expect((screen.getByRole('textbox', { name: 'SQL' }) as HTMLTextAreaElement).value).toBe(LEGACY_SQL.sql);
  expect(screen.getByText('Reporting period')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(snapshot()).toBe(before);
  expect(onUpdate).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalled();
});

test('an SQL edit changes the SQL only - every other key of the query stays', async () => {
  act(() => useAppBuilderStore.getState().setPageQueries([LEGACY_SQL]));
  const component = { id: 'w1', type: 'stat', content: 'Period', properties: { queryName: 'anaPeriod', valueField: 'period_text' } };
  open(component);
  fireEvent.change(screen.getByRole('textbox', { name: 'SQL' }), { target: { value: "SELECT '${filter.month}' AS period_text" } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(queries().anaPeriod).toEqual({ ...LEGACY_SQL, sql: "SELECT '${filter.month}' AS period_text" });
});

test('non-administrators never see SQL, cannot change it, and the generated SQL is never asked for', async () => {
  auth.admin = false;
  act(() => useAppBuilderStore.getState().setPageQueries([LEGACY_SQL]));
  const before = snapshot();
  const component = { id: 'w1', type: 'stat', content: 'Period', properties: { queryName: 'anaPeriod', valueField: 'period_text' } };
  const { onUpdate } = open(component);
  expect(screen.queryByRole('tab', { name: 'SQL' })).toBeNull();
  expect(document.body.textContent).not.toContain('SELECT');
  expect(screen.getByText(/written by an administrator/)).toBeTruthy();
  // what they may change: the look of the tile
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Reporting period' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(snapshot()).toBe(before);
  expect(onUpdate).toHaveBeenCalledWith('w1', 'c1', { content: 'Reporting period' });
  expect(calls('/chart/explain')).toHaveLength(0);
  // only the page's own run of its stored query - never a draft of the editor
  expect(calls('/api/datasets/45/query').every(c => JSON.parse(c[1].body).queryName === 'anaPeriod')).toBe(true);
});

test('by fields: slots build the chart description; the saved JSON reads back the same and re-applies unchanged', async () => {
  const component: any = { id: 'w2', type: 'chart', content: 'Cancellations per day', dataset: '45', properties: { chartType: 'line' } };
  const { onUpdate } = open(component);
  await waitFor(() => expect(calls('/fields')).toHaveLength(1));
  fireEvent.click(screen.getByRole('button', { name: 'Add something to measure' }));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'What to measure' })).getByRole('button', { name: /Cancellations/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Choose how to split' }));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Split by' })).getByRole('button', { name: /Received/ }));
  // personal data is never offered as a split or a colour
  fireEvent.click(screen.getByRole('button', { name: 'Choose a field for the colours' }));
  expect(within(screen.getByRole('dialog', { name: 'Colour by' })).queryByRole('button', { name: /Customer e-mail/ })).toBeNull();
  fireEvent.keyDown(screen.getByRole('dialog', { name: 'Colour by' }), { key: 'Escape' });

  await waitFor(() => expect(calls('/chart/preview').length).toBeGreaterThan(0), { timeout: 2000 });
  expect(JSON.parse(calls('/chart/preview')[0][1].body)).toMatchObject({
    datasetId: 45,
    pageId: 7,
    chart: { version: 1, metrics: [{ id: 'cancellations', metric: 'cancellations' }], x: { column: 'created_at', grain: 'day' } }
  });
  await waitFor(() => expect(screen.getByText(/Shows/).textContent).toMatch(/Shows Cancellations per day/));

  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  const saved = Object.values(queries()).find(q => q.kind === 'chart')!;
  expect(saved).toMatchObject({
    kind: 'chart',
    datasetId: '45',
    chart: { metrics: [{ id: 'cancellations', metric: 'cancellations' }], x: { column: 'created_at', grain: 'day' } }
  });
  const update = onUpdate.mock.calls[0][2];
  expect(update.properties).toMatchObject({ queryName: saved.name, chartType: 'line', xField: 'created_at', yFields: 'cancellations' });

  // the layout as an agent would read and write it back
  const json = JSON.stringify(Object.values(queries()));
  act(() => {
    useAppBuilderStore.getState().resetPageQueries();
    useAppBuilderStore.getState().setPageQueries(JSON.parse(json));
  });
  const tile = { ...component, properties: { ...component.properties, ...update.properties } };
  const state = initialBuilderState(tile);
  expect(state.metrics.map(m => m.metric)).toEqual(['cancellations']);
  expect(state.x).toEqual({ column: 'created_at', grain: 'day' });

  cleanup();
  const again = open(tile);
  await waitFor(() => expect(calls('/fields').length).toBeGreaterThan(1));
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(JSON.stringify(Object.values(queries()))).toBe(json);
  expect(again.onUpdate).not.toHaveBeenCalled();
});

test('continue in SQL (administrators): what does not come along is said first, the tile keeps its columns', async () => {
  const chart: PageQueryDef = {
    name: 'chartCancellations',
    kind: 'chart',
    datasetId: '45',
    sql: '',
    refreshIntervalMs: 60000,
    chart: {
      version: 1,
      metrics: [{ id: 'cancellations', metric: 'cancellations' }],
      x: { column: 'created_at', grain: 'day' },
      time: { range: 'last 30 days' },
      timeZone: 'Europe/Paris',
      analysis: { comparison: { offsets: ['1 week'], output: 'actual' }, band: { weeks: 4, stat: 'minmax' } },
      crossFilter: true
    }
  };
  act(() => useAppBuilderStore.getState().setPageQueries([chart]));
  const component: any = {
    id: 'w3',
    type: 'chart',
    content: 'Cancellations',
    properties: {
      queryName: 'chartCancellations',
      chartType: 'line',
      xField: 'created_at',
      yFields: 'cancellations,cancellations__prev_1w',
      bands: 'auto',
      pointClick: 'drill'
    }
  };
  const { onUpdate } = open(component);
  await waitFor(() => expect(calls('/fields')).toHaveLength(1));
  fireEvent.click(screen.getByRole('tab', { name: 'SQL' }));
  expect(screen.getByText(/There is no way back/)).toBeTruthy();
  expect(screen.getByText(/Not taken along: the comparison with an earlier period, the usual band, showing the rows behind a point/)).toBeTruthy();
  await waitFor(() => expect((screen.getByRole('button', { name: /continue in SQL/ }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: /continue in SQL/ }));

  await waitFor(() => expect((screen.getByRole('textbox', { name: 'SQL' }) as HTMLTextAreaElement).value).toBe(PAGE_SQL));
  const asked = JSON.parse(calls('/chart/explain')[0][1].body).chart;
  expect(asked.analysis).toBeUndefined();
  expect(asked.crossFilter).toBe(false);
  await waitFor(() => expect(calls('/api/datasets/45/query')).toHaveLength(1));
  // the fields tab says there is no way back once applied, but it can still be undone now
  fireEvent.click(screen.getByRole('tab', { name: 'By fields' }));
  expect(screen.getByRole('button', { name: /Back to fields/ })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(queries().chartCancellations).toEqual({ name: 'chartCancellations', datasetId: '45', sql: PAGE_SQL, refreshIntervalMs: 60000 });
  const props = onUpdate.mock.calls[0][2].properties;
  expect(props).toMatchObject({ queryName: 'chartCancellations', xField: 'created_at', yFields: 'cancellations', bands: '', pointClick: '' });
});
