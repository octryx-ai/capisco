import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PageQueriesSection } from '../PageQueriesSection';
import { useAppBuilderStore } from '../../../store';
import { toDatasetId, canSaveToLibrary } from '../pageQueries/SaveToLibrary';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_k: string, o?: any) => String(o?.defaultValue ?? _k).replace(/\{\{(\w+)\}\}/g, (_m, key) => String(o?.[key] ?? '')),
    i18n: { language: 'en' }
  })
}));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ hasRole: (r: string) => r === 'ADMIN' }) }));

type Template = { id: number; name: string; description?: string | null; datasetId?: number | null; sql?: string | null };

/** A tiny in-memory /api/appbuilder/query-library that records what the Studio sent. */
let templates: Template[];
let calls: { method: string; url: string; body?: any }[];

beforeEach(() => {
  templates = [{ id: 1, name: 'top_customers', description: 'Top customers', datasetId: 3, sql: 'SELECT 1' }];
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method || 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, url: String(url), body });
      if (!String(url).includes('/api/appbuilder/query-library')) return { ok: true, status: 200, json: async () => [] };
      const id = Number(String(url).split('/').pop());
      if (method === 'GET') return { ok: true, status: 200, json: async () => [...templates].sort((a, b) => a.name.localeCompare(b.name)) };
      if (method === 'POST') {
        const created = { ...body, id: 100 + templates.length };
        templates.push(created);
        return { ok: true, status: 200, json: async () => created };
      }
      if (method === 'PUT') {
        templates = templates.map(tpl => (tpl.id === id ? { ...tpl, ...body } : tpl));
        return { ok: true, status: 200, json: async () => templates.find(tpl => tpl.id === id) };
      }
      if (method === 'DELETE') {
        templates = templates.filter(tpl => tpl.id !== id);
        return { ok: true, status: 204, json: async () => ({}) };
      }
      return { ok: false, status: 405, json: async () => ({}) };
    })
  );
});
afterEach(() => {
  cleanup();
  useAppBuilderStore.getState().resetPageQueries();
  vi.unstubAllGlobals();
});

const writes = () => calls.filter(c => c.method !== 'GET' && c.url.includes('query-library'));

it('saves a page query to the library with name and description; dataset and SQL come from the query', async () => {
  useAppBuilderStore
    .getState()
    .setPageQueries([{ name: 'orders_by_day', datasetId: '7', sql: 'SELECT day, count(*) FROM orders GROUP BY day', description: 'Orders per day' }]);
  render(<PageQueriesSection datasets={[]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Save to library' }));
  const form = screen.getByRole('form', { name: 'Save to library' });
  expect(within(form).getByLabelText('Template name')).toHaveValue('orders_by_day');
  expect(within(form).getByLabelText('Description')).toHaveValue('Orders per day');
  fireEvent.change(within(form).getByLabelText('Template name'), { target: { value: 'Orders per day' } });
  fireEvent.click(within(form).getByRole('button', { name: 'Save' }));

  await screen.findByText('Saved to the library as "Orders per day".');
  expect(writes()).toEqual([
    {
      method: 'POST',
      url: expect.stringContaining('/api/appbuilder/query-library'),
      body: { name: 'Orders per day', description: 'Orders per day', datasetId: 7, sql: 'SELECT day, count(*) FROM orders GROUP BY day' }
    }
  ]);
});

it('asks before it updates a template of the same name, and updates only after the confirmation', async () => {
  useAppBuilderStore.getState().setPageQueries([{ name: 'top_customers', datasetId: 9, sql: 'SELECT customer FROM m' }]);
  render(<PageQueriesSection datasets={[]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Save to library' }));
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'New text' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  const dialog = await screen.findByRole('alertdialog', { name: 'Update template?' });
  expect(dialog).toHaveTextContent('A template named "top_customers" already exists.');
  expect(writes()).toHaveLength(0);

  // "Back" leaves the library alone
  fireEvent.click(within(dialog).getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('form', { name: 'Save to library' })).toBeInTheDocument();
  expect(writes()).toHaveLength(0);

  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Update template' }));
  await screen.findByText('Template "top_customers" updated in the library.');
  expect(writes()).toEqual([
    {
      method: 'PUT',
      url: expect.stringMatching(/\/query-library\/1$/),
      body: { name: 'top_customers', description: 'New text', datasetId: 9, sql: 'SELECT customer FROM m' }
    }
  ]);
});

it('offers "Save to library" only on SQL queries that have a statement', () => {
  useAppBuilderStore.getState().setPageQueries([
    { name: 'empty', datasetId: 1, sql: '' },
    { name: 'prov', kind: 'provider', providerId: 'x', datasetId: '', sql: '' },
    { name: 'derived', datasetId: '', sql: 'SELECT 1', derive: { from: 'empty' } as any }
  ]);
  render(<PageQueriesSection datasets={[]} />);
  expect(screen.queryByRole('button', { name: 'Save to library' })).not.toBeInTheDocument();
  expect(canSaveToLibrary({ name: 'q', datasetId: 1, sql: 'SELECT 1' })).toBe(true);
  expect(toDatasetId('12')).toBe(12);
  expect(toDatasetId('')).toBeNull();
  expect(toDatasetId('abc')).toBeNull();
});

it('adopts a template from the library as a page query (the Studio runs it as usual)', async () => {
  render(<PageQueriesSection datasets={[]} />);
  fireEvent.click(screen.getByRole('button', { name: /From library/ }));
  fireEvent.click(await screen.findByText('top_customers'));
  expect(useAppBuilderStore.getState().pageQueries.top_customers).toMatchObject({ datasetId: '3', sql: 'SELECT 1', runOnLoad: false });
});

it('renames a template from the "From library" menu and refuses a name that is taken', async () => {
  templates.push({ id: 2, name: 'other', datasetId: 1, sql: 'SELECT 2' });
  render(<PageQueriesSection datasets={[]} />);
  fireEvent.click(screen.getByRole('button', { name: /From library/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Rename top_customers' }));
  const input = screen.getByLabelText('New name');
  fireEvent.change(input, { target: { value: 'other' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(await screen.findByRole('alert')).toHaveTextContent('A template named "other" already exists.');
  expect(writes()).toHaveLength(0);

  fireEvent.change(screen.getByLabelText('New name'), { target: { value: 'Top customers 2026' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
  await screen.findByText('Top customers 2026');
  // the whole template goes along: PUT replaces description, dataset and SQL too
  expect(writes()).toEqual([
    {
      method: 'PUT',
      url: expect.stringMatching(/\/query-library\/1$/),
      body: { name: 'Top customers 2026', description: 'Top customers', datasetId: 3, sql: 'SELECT 1' }
    }
  ]);
});

it('deletes a template from the "From library" menu after a confirmation', async () => {
  render(<PageQueriesSection datasets={[]} />);
  fireEvent.click(screen.getByRole('button', { name: /From library/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Delete top_customers' }));
  expect(screen.getByText(/Delete "top_customers"\?/)).toBeInTheDocument();
  expect(writes()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.getByText(/No templates yet/)).toBeInTheDocument());
  expect(writes()).toEqual([{ method: 'DELETE', url: expect.stringMatching(/\/query-library\/1$/), body: undefined }]);
  expect(Object.keys(useAppBuilderStore.getState().pageQueries)).toHaveLength(0);
});
