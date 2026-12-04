import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useAppBuilderStore } from '../../store';
import { StartTabs } from '../StartTabs';
import { StartersDialog } from '../StartersDialog';
import { StartersHost } from '../StartersHost';
import { OPEN_STARTERS, accessOf, getStartAccess, setStartAccess } from '../events';
import { ADD_TILE } from '../../components/tiles/tileEvents';

/**
 * Who may use templates (EDIT on the page or ADMIN; never a caller held to some tenants - they never get EDIT from
 * the server), and that taking a result over changes the editor's page only: nothing is saved, nothing published.
 */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: any) => String(o?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => String(o?.[k] ?? '')),
    i18n: { language: 'en' }
  })
}));
vi.mock('../../modules', () => ({}));
vi.mock('../../components/widgeteditor/panes/TilePreview', () => ({
  TilePreview: ({ component }: any) => <div data-testid="tile-preview" data-type={component.type} />
}));

const field = (name: string, type: string) => ({
  name,
  label: name,
  type,
  personal: false,
  usage: {
    dimension: type !== 'number',
    timeAxis: type === 'time',
    filterOps: ['=', 'in'],
    aggregates: type === 'number' ? ['sum', 'count'] : ['count', 'count_distinct']
  }
});
const FIELDS = {
  datasetId: 45,
  name: 'Orders',
  chartable: true,
  dialect: 'postgresql',
  defaultTimeColumn: 'created_at',
  fields: [field('created_at', 'time'), field('channel', 'text'), field('amount_eur', 'number')],
  metrics: [{ name: 'cancellations', label: 'Cancellations' }]
};
const DATASETS = [{ id: 45, name: 'Orders' }];

let fetchMock: ReturnType<typeof vi.fn>;
let rights: unknown = { canEdit: true, isAdmin: true };
const calls = (part: string) => fetchMock.mock.calls.filter(c => String(c[0]).includes(part));

beforeEach(() => {
  (window as any).appBuilderPageId = 7;
  fetchMock = vi.fn(async (url: string) => {
    const u = String(url);
    if (u.includes('/permissions/mine'))
      return rights === 'error' ? { ok: false, status: 500, json: async () => ({}) } : { ok: true, json: async () => rights };
    if (u.includes('/chart/datasets/45/fields')) return { ok: true, json: async () => FIELDS };
    if (u.includes('/chart/preview')) return { ok: true, json: async () => ({ columns: [], rows: [], rowCount: 0, truncated: false, executionTimeMs: 1 }) };
    if (u.includes('/api/page-providers')) return { ok: true, json: async () => [] };
    return { ok: false, status: 404, text: async () => '', json: async () => ({}) };
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  act(() => {
    const s = useAppBuilderStore.getState();
    s.setContainers([], { pushToHistory: false });
    s.setSettings({});
    s.resetPageQueries();
    setStartAccess({ edit: false, admin: false });
  });
  delete (window as any).appBuilderPageId;
  vi.unstubAllGlobals();
});

test('access from the server answer: EDIT or ADMIN, anything unclear is no', () => {
  expect(accessOf({ canEdit: true, isAdmin: false })).toEqual({ edit: true, admin: false });
  expect(accessOf({ canEdit: false, isAdmin: true })).toEqual({ edit: true, admin: true });
  // a tenant user: the server never grants them EDIT (AppBuilderPageAccessService), so nothing is offered
  expect(accessOf({ canEdit: false, isAdmin: false })).toEqual({ edit: false, admin: false });
  expect(accessOf({ canEdit: 'true' })).toEqual({ edit: false, admin: false });
  expect(accessOf(null)).toEqual({ edit: false, admin: false });
});

const host = () =>
  render(
    <MemoryRouter initialEntries={['/appbuilder/7/edit']}>
      <StartersHost pageId="7" />
    </MemoryRouter>
  );

test.each([
  ['a reader (no EDIT)', { canEdit: false, isAdmin: false }],
  ['a tenant-restricted user (the server says canEdit false)', { canEdit: false, isAdmin: false, owner: 'them', isOwner: true }],
  ['no answer', 'error']
])('%s gets no templates', async (_who, answer) => {
  rights = answer;
  host();
  await waitFor(() => expect(calls('/pages/7/permissions/mine')).toHaveLength(1));
  await act(async () => {
    await Promise.resolve();
  });
  expect(getStartAccess()).toEqual({ edit: false, admin: false });
  const { container } = render(<StartTabs current="tile" onPick={() => {}} />);
  expect(container.innerHTML).toBe('');
  // asked anyway (an event), the window refuses
  act(() => {
    document.dispatchEvent(new CustomEvent(OPEN_STARTERS, { detail: { tab: 'templates' } }));
  });
  expect(await screen.findByRole('alert')).toHaveTextContent('Templates are for people who may edit this page.');
  expect(screen.queryByRole('button', { name: 'Build the page' })).toBeNull();
});

test('an editor gets the tabs; the tile editor tab hands back to "Add tile" at the same place', async () => {
  rights = { canEdit: true, isAdmin: false };
  host();
  await waitFor(() => expect(getStartAccess()).toEqual({ edit: true, admin: false }));
  const added = vi.fn();
  document.addEventListener(ADD_TILE, added);
  act(() => {
    document.dispatchEvent(new CustomEvent(ADD_TILE, { detail: { containerId: 'c1', afterId: 'w1' } }));
  });
  act(() => {
    document.dispatchEvent(new CustomEvent(OPEN_STARTERS, { detail: { tab: 'templates', target: { containerId: 'c1', afterId: 'w1' } } }));
  });
  const tabs = await screen.findByRole('tablist', { name: 'How to start' });
  expect(
    within(tabs)
      .getAllByRole('tab')
      .map(t => t.textContent)
  ).toEqual(['Own tile', 'Templates']);
  fireEvent.click(within(tabs).getByRole('tab', { name: 'Own tile' }));
  expect(added).toHaveBeenLastCalledWith(expect.objectContaining({ detail: { containerId: 'c1', afterId: 'w1' } }));
  document.removeEventListener(ADD_TILE, added);
});

test('templates build a new page: one section, chart queries and the page header', async () => {
  act(() => setStartAccess({ edit: true, admin: false }));
  render(<StartersDialog tab="templates" page datasets={DATASETS} onTab={() => {}} onClose={() => {}} />);
  // a new page offers the usual blocks pre-selected and has no "own tile" tab
  expect(screen.queryByRole('tab', { name: 'Own tile' })).toBeNull();
  expect(screen.getAllByRole('button', { pressed: true }).map(b => b.getAttribute('data-template'))).toEqual(['kpiRow', 'trend', 'topN', 'distribution']);
  await screen.findByLabelText('Which time field?');
  expect((screen.getByLabelText('Add the page header: time range & filters for every tile') as HTMLInputElement).checked).toBe(true);
  await waitFor(() => expect(screen.getAllByTestId('tile-preview').length).toBe(4));
  fireEvent.click(screen.getByRole('button', { name: 'Build the page' }));
  const state = useAppBuilderStore.getState();
  expect(state.containers).toHaveLength(1);
  expect(state.containers[0].components.map(c => c.type)).toEqual(['bignumber', 'chart', 'aggrid', 'chart']);
  const queries = Object.values(state.pageQueries);
  expect(queries.every(q => q.kind === 'chart' && q.datasetId === '45')).toBe(true);
  // the header: time range and the category as a filter, its values read by a chart query of its own
  const header = (state.settings as any).pageFilters;
  expect(header.time).toMatchObject({ name: 'range', defaultValue: '7d' });
  expect(header.filters).toEqual([expect.objectContaining({ name: 'channel', optionsQuery: expect.any(String) })]);
  expect(queries.filter(q => q.chart?.filters?.some(f => f.param === 'channel'))).toHaveLength(4);
});
