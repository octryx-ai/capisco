import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Sidebar from '../Sidebar';
import WorkspaceSwitcher from '../WorkspaceSwitcher';

const { read, auth } = vi.hoisted(() => ({
  read: vi.fn(),
  auth: { getApiHeaders: () => ({}), getBackendUrl: () => '/fixture', hasRole: (role: string) => role === 'ADMIN' && auth.admin, admin: true }
}));
vi.mock('../../../utils/apiCache', () => ({ cachedGet: read }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../assistant/AssistantState', () => ({ useAssistant: () => ({ visible: false }) }));
vi.mock('../../../hooks/useDynamicTranslation', () => ({
  default: () => ({
    translate: (_key: string, fallback: string, params?: Record<string, unknown>) =>
      String(fallback).replace(/\{(\w+)\}/g, (_m, k) => String(params?.[k] ?? ''))
  })
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// Invented fixtures: two business applications in two workspaces.
const tickets = {
  id: 11,
  name: 'Help Desk',
  startPath: '/tickets',
  menu: [
    {
      id: 12,
      type: 'section',
      title: 'Tickets menu',
      visible: true,
      children: [{ id: 13, type: 'item', title: 'Open tickets', visible: true, path: '/tickets' }]
    }
  ]
};
const docs = {
  id: 21,
  name: 'Docs Hub',
  startPath: '/docs',
  menu: [{ id: 22, type: 'section', title: 'Docs menu', visible: true, children: [{ id: 23, type: 'item', title: 'Articles', visible: true, path: '/docs' }] }]
};
const ops = { id: 'ops', key: 'ops', name: 'Operations', icon: 'Inbox', color: '#43539c', applications: [tickets] };
const eng = { id: 'eng', key: 'eng', name: 'Engineering', icon: 'BookOpen', color: '#2f736d', applications: [docs] };

const workspaceState = (active = ops) => ({
  workspaces: [ops, eng],
  active,
  setActive: vi.fn(),
  workspaceOfApplication: (id: number | string) => [ops, eng].find(ws => ws.applications.some(app => String(app.id) === String(id))) || null,
  loading: false,
  source: 'api' as const
});

const showRail = (path: string, workspace = workspaceState()) => {
  read.mockImplementation((url: string) => Promise.resolve(url.endsWith('/mine') ? [tickets, docs] : []));
  render(
    <MemoryRouter initialEntries={[path]}>
      <Sidebar sidebarOpen toggleSidebar={() => {}} setActiveMenu={() => {}} user={{ roles: ['USER'] }} workspace={workspace} />
    </MemoryRouter>
  );
  return workspace;
};

beforeEach(() => {
  read.mockReset();
  sessionStorage.clear();
  auth.admin = true;
});

it('lists only the applications of the active workspace in the rail', async () => {
  showRail('/');
  await screen.findByRole('link', { name: 'Help Desk', exact: true });
  expect(screen.getByText('Operations')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Docs Hub', exact: true })).toBeNull();
  expect(screen.getByRole('link', { name: 'Start', exact: true }).getAttribute('aria-current')).toBe('page');
});

it('unfolds the menu of the open application under its entry', async () => {
  showRail('/tickets');
  const page = await screen.findByRole('link', { name: 'Open tickets', exact: true });
  expect(page.getAttribute('aria-current')).toBe('page');
  expect(page.closest('.cs-ws-appnav')).toBeTruthy();
});

it('moves to the owning workspace when an application of another workspace is opened by link', async () => {
  const workspace = showRail('/docs');
  await waitFor(() => expect(workspace.setActive).toHaveBeenCalledWith('eng'));
});

it('opens the switcher, groups workspaces and switches on click', () => {
  const onSelect = vi.fn();
  render(
    <MemoryRouter>
      <WorkspaceSwitcher workspaces={[ops, eng]} active={ops} onSelect={onSelect} />
    </MemoryRouter>
  );
  fireEvent.click(screen.getByRole('button', { name: /Operations/ }));
  const dialog = screen.getByRole('dialog', { name: 'Switch workspace' });
  expect(dialog.textContent).toContain('Engineering');
  expect(screen.getByRole('link', { name: 'Manage workspaces' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Engineering/ }));
  expect(onSelect).toHaveBeenCalledWith('eng');
});

it('shows a single workspace as a plain label with nothing to open for non-admins', () => {
  auth.admin = false;
  render(
    <MemoryRouter>
      <WorkspaceSwitcher workspaces={[ops]} active={ops} onSelect={() => {}} />
    </MemoryRouter>
  );
  expect(screen.getByText('Operations')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Operations/ })).toBeNull();
});
