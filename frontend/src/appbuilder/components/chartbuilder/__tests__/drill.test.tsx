import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { useAppBuilderStore } from '../../../store';
import { ChartDrillHost } from '../ChartDrillHost';
import { CHART_POINT_EVENT } from '../../../chartquery/drill';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: any) => String(o?.defaultValue || key).replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => String(o?.[k] ?? ''))
  })
}));
vi.mock('../RowsGrid', () => ({
  RowsGrid: ({ rows, columns }: any) => (
    <table>
      <thead>
        <tr>
          {columns.map((c: any) => (
            <th key={c.name}>{c.label || c.name}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r: any, i: number) => (
          <tr key={i}>
            {columns.map((c: any) => (
              <td key={c.name}>{String(r[c.name])}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}));

const chart = {
  version: 1 as const,
  metrics: [{ id: 'cancellations', metric: 'cancellations' }],
  x: { column: 'created_at', grain: 'day' as const },
  groupBy: ['tenant_alias'],
  filters: [{ column: 'tenant_alias', op: 'in' as const, param: 'tenant' }]
};
const point = (extra: Record<string, unknown> = {}) => ({
  version: 1,
  componentId: 'w1',
  pageId: 7,
  queryName: 'chartCancellations',
  intent: 'drill',
  point: { x: '2026-11-01T00:00:00', groups: { tenant_alias: 'Acme' } },
  series: { key: 'Acme', label: 'Acme' },
  value: 3,
  row: {},
  chartType: 'line',
  ...extra
});
const click = (detail: Record<string, unknown>) =>
  act(() => {
    document.dispatchEvent(new CustomEvent(CHART_POINT_EVENT, { detail }));
  });

beforeEach(() => {
  (window as any).appBuilderPageId = 7;
  (window as any).appBuilderPageFilters = { tenant: ['Acme'] };
  act(() =>
    useAppBuilderStore.getState().setPageQueries([
      { name: 'chartCancellations', kind: 'chart', datasetId: '45', sql: '', chart, params: { tenant: '${filter.tenant}' } },
      { name: 'sqlRows', datasetId: '45', sql: 'SELECT 1' }
    ])
  );
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
  delete (window as any).appBuilderPageId;
  delete (window as any).appBuilderPageFilters;
  delete (window as any).appBuilderRegistered;
  vi.unstubAllGlobals();
});

const rows = {
  columns: ['created_at', 'customer', 'amount_eur'],
  rows: [{ created_at: '2026-11-01T10:12:00', customer: 'Shop A', amount_eur: 12.5 }],
  hasMore: false
};

test('a drill click shows the rows behind the point: the chart values plus x and the group of the point', async () => {
  (window as any).appBuilderRegistered = true;
  const fetchMock = vi.fn(async () => ({ ok: true, json: async () => rows }));
  vi.stubGlobal('fetch', fetchMock);
  render(<ChartDrillHost />);
  click(point());
  await waitFor(() => expect(screen.getByText('Shop A')).toBeTruthy());
  const [url, init] = fetchMock.mock.calls[0] as any[];
  expect(String(url)).toMatch(/\/api\/appbuilder\/v2\/pages\/7\/chart\/drill$/);
  expect(JSON.parse(init.body)).toEqual({
    query: 'chartCancellations',
    values: { tenant: ['Acme'] },
    point: { x: '2026-11-01T00:00:00', groups: { tenant_alias: 'Acme' } }
  });
  expect(screen.getByRole('dialog')).toBeTruthy();
});

test('in the editor the draft drills through /chart/preview/drill', async () => {
  const fetchMock = vi.fn(async () => ({ ok: true, json: async () => rows }));
  vi.stubGlobal('fetch', fetchMock);
  render(<ChartDrillHost />);
  click(point());
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [url, init] = fetchMock.mock.calls[0] as any[];
  expect(String(url)).toMatch(/\/chart\/preview\/drill$/);
  expect(JSON.parse(init.body)).toMatchObject({ datasetId: 45, chart, pageId: 7, point: { x: '2026-11-01T00:00:00', groups: { tenant_alias: 'Acme' } } });
});

test('select clicks, SQL queries and the client-side "Other" bundle are not drilled', async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  render(<ChartDrillHost />);
  click(point({ intent: 'select' }));
  click(point({ queryName: 'sqlRows' }));
  click(point({ series: { key: '__other__', label: 'Other' }, point: { x: 'a', groups: {} } }));
  await act(async () => {
    await Promise.resolve();
  });
  expect(fetchMock).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('a refused drill shows the server reason', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false, status: 400, text: async () => JSON.stringify({ error: "The page value 'tenant' is required" }) }))
  );
  render(<ChartDrillHost />);
  click(point());
  await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/is required/));
});

test('the table headers are the dataset field labels the drill answer names; a column without one keeps its name', async () => {
  (window as any).appBuilderRegistered = true;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({ ...rows, columnLabels: { created_at: 'Received', customer: 'Customer' } }) }))
  );
  render(<ChartDrillHost />);
  click(point());
  await waitFor(() => expect(screen.getByText('Shop A')).toBeTruthy());
  expect(screen.getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Received', 'Customer', 'amount_eur']);
});
