import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { PrimaryNavigationEditor } from '../PrimaryNavigationEditor';

const { get, route, auth } = vi.hoisted(() => ({
  get: vi.fn(),
  route: { pageId: '78' },
  auth: { getBackendUrl: () => '/capisco', getApiHeaders: () => ({ Authorization: 'Bearer fixture' }), user: { id: 'fixture' } }
}));
vi.mock('axios', () => ({ default: { get } }));
vi.mock('react-router-dom', () => ({ useParams: () => route }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../../utils/AppIcon', () => ({ AppIcon: () => null, resolveIcon: () => ({ Component: () => null }) }));
vi.mock('../../../modules/aggrid/shared/iconCatalog', () => ({ ICON_OPTIONS: [] }));

const apps = [
  {
    id: 67,
    menu: [
      { id: 1, title: 'Overview', path: '/analytics/overview' },
      { visible: false, children: [{ id: 2, path: '/restricted' }] }
    ]
  },
  { id: 1, menu: [{ id: 3, path: '/platform' }] }
];
const deferred = () => {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>(done => {
    resolve = done;
  });
  return { promise, resolve };
};
const options = () => [...document.querySelectorAll('#primary-navigation-paths option')].map(option => option.getAttribute('value'));
const load = (applicationId: number | null = 67) =>
  get.mockImplementation((url: string) => Promise.resolve({ data: url.endsWith('/mine') ? apps : { applicationId } }));
const show = (value = '[]', onChange = vi.fn()) => render(<PrimaryNavigationEditor value={value} onChange={onChange} />);
beforeEach(() => {
  get.mockReset();
  route.pageId = '78';
  auth.user = { id: 'fixture' };
  sessionStorage.clear();
});

it('loads authenticated public URLs and resolves the page owner instead of stale platform session scope', async () => {
  sessionStorage.setItem('currentAppId', '1');
  load();
  show();
  expect(screen.getByRole('status').textContent).toBe('workbench.navigationLoading');
  await waitFor(() => expect(options()).toEqual(['/analytics/overview']));
  expect(get).toHaveBeenCalledWith(
    '/capisco/api/applications/mine',
    expect.objectContaining({ headers: { Authorization: 'Bearer fixture' }, withCredentials: true, signal: expect.any(AbortSignal) })
  );
  expect(get).toHaveBeenCalledWith('/capisco/api/appbuilder/v2/pages/78/layout', expect.any(Object));
});

it('does not retain prior paths when the page owner is missing or unavailable', async () => {
  load();
  const view = show();
  await waitFor(() => expect(options()).toHaveLength(1));
  load(99);
  route.pageId = '95';
  view.rerender(<PrimaryNavigationEditor value="[]" onChange={() => {}} />);
  await screen.findByText('workbench.navigationNoApplication');
  expect(options()).toEqual([]);
});

it('ignores late previous page responses and aborts the old scoped requests', async () => {
  const old = deferred();
  get.mockImplementation((url: string) => (url.endsWith('/mine') ? Promise.resolve({ data: apps }) : old.promise));
  const view = show();
  const oldSignal = get.mock.calls[0][1].signal;
  load(1);
  route.pageId = '95';
  view.rerender(<PrimaryNavigationEditor value="[]" onChange={() => {}} />);
  await waitFor(() => expect(options()).toEqual(['/platform']));
  expect(oldSignal.aborted).toBe(true);
  await act(async () => old.resolve({ data: { applicationId: 67 } }));
  expect(options()).toEqual(['/platform']);
});

it('shows a translated failure and retries without discarding navigation edits', async () => {
  get.mockRejectedValue(new Error('fixture failure'));
  const change = vi.fn();
  show('[{"path":"/existing"}]', change);
  await screen.findByRole('alert');
  expect(screen.getByDisplayValue('/existing')).toBeTruthy();
  expect(options()).toEqual([]);
  load();
  fireEvent.click(screen.getByRole('button', { name: 'assistant.retry' }));
  await waitFor(() => expect(options()).toEqual(['/analytics/overview']));
  expect(change).not.toHaveBeenCalled();
});

it('allows a seventh navigation entry and editor controls cannot submit an enclosing form', async () => {
  load();
  const change = vi.fn();
  let submitted = 0;
  const value = JSON.stringify(Array.from({ length: 6 }, (_, i) => ({ path: `/page-${i}` })));
  render(
    <form
      onSubmit={event => {
        event.preventDefault();
        submitted++;
      }}
    >
      <PrimaryNavigationEditor value={value} onChange={change} />
    </form>
  );
  await waitFor(() => expect(options()).toHaveLength(1));
  fireEvent.click(screen.getByRole('button', { name: 'workbench.addEntry' }));
  expect(JSON.parse(change.mock.calls[0][0])).toHaveLength(7);
  expect(submitted).toBe(0);
});

it('does not borrow session scope for a missing page and rejects a denied page read', async () => {
  route.pageId = '';
  load();
  const view = show();
  await screen.findByText('workbench.navigationNoApplication');
  expect(get).not.toHaveBeenCalled();
  route.pageId = '78';
  get.mockImplementation((url: string) => (url.endsWith('/mine') ? Promise.resolve({ data: apps }) : Promise.reject(new Error('403'))));
  view.rerender(<PrimaryNavigationEditor value="[]" onChange={() => {}} />);
  await screen.findByText('workbench.navigationLoadFailed');
  expect(options()).toEqual([]);
});

it('clears the previous user catalogue and ignores its pending response after a session change', async () => {
  const old = deferred();
  get.mockImplementation(() => old.promise);
  const view = show();
  const oldSignal = get.mock.calls[0][1].signal;
  auth.user = { id: 'another-user' };
  load(99);
  view.rerender(<PrimaryNavigationEditor value="[]" onChange={() => {}} />);
  await screen.findByText('workbench.navigationNoApplication');
  expect(oldSignal.aborted).toBe(true);
  await act(async () => old.resolve({ data: apps }));
  expect(options()).toEqual([]);
});
