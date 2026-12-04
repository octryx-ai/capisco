import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Sidebar from '../Sidebar';

const { read, auth } = vi.hoisted(() => ({
  read: vi.fn(),
  auth: { getApiHeaders: () => ({}), getBackendUrl: () => '/fixture', hasRole: () => false }
}));
vi.mock('../../../utils/apiCache', () => ({ cachedGet: read, invalidate: vi.fn() }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../assistant/AssistantState', () => ({ useAssistant: () => ({ visible: false }) }));
vi.mock('../../../hooks/useDynamicTranslation', () => ({ default: () => ({ translate: (_key: string, fallback: string) => fallback }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options?: any) => options?.defaultValue ?? key }) }));

// Invented fixture: a workbench-style application with two primary items.
const workbench = { id: 51, name: 'Desk', startPath: '/desk/queue', menu: [
  { id: 52, type: 'section', title: 'Work', visible: true, children: [
    { id: 53, type: 'item', title: 'Queue', visible: true, path: '/desk/queue' },
    { id: 54, type: 'item', title: 'Search', visible: true, path: '/desk/search' }
  ] },
  { id: 55, type: 'section', title: 'Reports', visible: true, children: [
    { id: 56, type: 'item', title: 'Monthly', visible: true, path: '/desk/monthly' }
  ] }
] };
const primary = JSON.stringify([{ path: '/desk/queue' }, { path: '/desk/search' }]);

it('shows the rest of a workbench menu as a visible group without repeating primary items', async () => {
  read.mockImplementation((url: string) => Promise.resolve(url.endsWith('/mine') ? [workbench] : []));
  sessionStorage.setItem('currentAppId', '51');
  render(
    <MemoryRouter initialEntries={['/desk/queue']}>
      <Sidebar sidebarOpen toggleSidebar={() => {}} setActiveMenu={() => {}} user={{ roles: ['USER'] }}
        presentationPreset="workbench" primaryNavigation={primary} />
    </MemoryRouter>
  );
  await screen.findByRole('group', { name: 'More navigation' });
  // No <details>: nothing is hidden behind the fold any more.
  expect(document.querySelector('details.apb-extra-navigation')).toBeNull();
  // Primary items appear once; "Work" has nothing left and drops out.
  expect(screen.getAllByRole('link', { name: 'Queue' })).toHaveLength(1);
  expect(screen.getAllByRole('link', { name: 'Search' })).toHaveLength(1);
  expect(screen.queryByRole('button', { name: /Work/ })).toBeNull();
  expect(screen.getByRole('button', { name: /Reports/ })).toBeTruthy();
});

it('renders platform menu entries that have no section in an "Other" group', async () => {
  const menu = [
    { id: 1, type: 'section', title: 'System', visible: true, children: [{ id: 2, type: 'item', title: 'Users', visible: true, path: '/users' }] },
    { id: 3, type: 'item', title: 'Models & training', visible: true, path: '/appbuilder/74/view', parentId: null }
  ];
  read.mockImplementation((url: string) => Promise.resolve(url.endsWith('/mine') ? [] : url.endsWith('/api/menu') ? menu : []));
  sessionStorage.clear();
  render(
    <MemoryRouter initialEntries={['/users']}>
      <Sidebar sidebarOpen toggleSidebar={() => {}} setActiveMenu={() => {}} user={{ roles: ['ADMIN'] }} />
    </MemoryRouter>
  );
  expect(await screen.findByRole('link', { name: 'Models & training' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Other' })).toBeTruthy();
});
