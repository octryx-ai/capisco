import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Sidebar from '../Sidebar';

const { read, auth } = vi.hoisted(() => ({
  read: vi.fn(),
  auth: { getApiHeaders: () => ({}), getBackendUrl: () => '/fixture', hasRole: (role: string) => role === 'ADMIN' && auth.admin, admin: false }
}));
vi.mock('../../../utils/apiCache', () => ({ cachedGet: read }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../assistant/AssistantState', () => ({ useAssistant: () => ({ visible: false }) }));
vi.mock('../../../hooks/useDynamicTranslation', () => ({
  default: () => ({ translate: (_key: string, fallback: string) => fallback })
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// Invented fixtures: one business application and the platform menu with its build tools.
const tickets = { id: 11, name: 'Help Desk', startPath: '/tickets', menu: [] };
const platformMenu = [
  { id: 1, type: 'section', title: 'Development', visible: true, children: [
    { id: 2, type: 'item', title: 'App Builder', path: '/appbuilder', visible: true, parentId: 1 }
  ] }
];
const business = (myRole: 'owner' | 'builder' | null) =>
  ({ id: 3, key: 'ops', name: 'Operations', icon: 'Inbox', color: '#43539c', myRole, applications: [tickets] });
const administration = { id: 9, key: 'administration', name: 'Administration', icon: 'Settings', color: '#475569', builtIn: true, applications: [] };

const showRail = (path: string, active: any) => {
  read.mockImplementation((url: string) => Promise.resolve(url.endsWith('/api/menu') ? platformMenu : url.endsWith('/mine') ? [tickets] : []));
  const workspace = { workspaces: [active], active, setActive: vi.fn(), workspaceOfApplication: () => null, loading: false, source: 'api' };
  render(
    <MemoryRouter initialEntries={[path]}>
      <Sidebar sidebarOpen toggleSidebar={() => {}} setActiveMenu={() => {}} user={{ roles: ['USER'] }} workspace={workspace} />
    </MemoryRouter>
  );
};

const gear = () => screen.queryByTestId('workspace-settings-gear');

beforeEach(() => {
  read.mockReset();
  auth.admin = false;
});

describe('the gear next to the workspace name', () => {
  it('is hidden from a user who only uses the workspace', async () => {
    showRail('/', business(null));
    await screen.findByRole('link', { name: 'Help Desk', exact: true });
    expect(gear()).toBeNull();
  });

  it.each(['owner', 'builder'] as const)('opens the settings of this workspace for its %s', async role => {
    showRail('/', business(role));
    await screen.findByRole('link', { name: 'Help Desk', exact: true });
    expect(gear()?.getAttribute('href')).toBe('/workspaces/ops/settings');
  });

  it('is there for an administrator of a business workspace', async () => {
    auth.admin = true;
    showRail('/', business(null));
    await screen.findByRole('link', { name: 'Help Desk', exact: true });
    expect(gear()).not.toBeNull();
  });

  it('is not offered on the Administration workspace', () => {
    auth.admin = true;
    showRail('/', administration);
    expect(gear()).toBeNull();
  });
});

describe('build tools in the navigation', () => {
  it('stay out of a business workspace, even on a build route', async () => {
    auth.admin = true;
    showRail('/workflows', business('owner'));
    await screen.findByRole('link', { name: 'Help Desk', exact: true });
    expect(screen.queryByRole('link', { name: 'App Builder' })).toBeNull();
    expect(screen.queryByText('Development')).toBeNull();
    expect(read.mock.calls.some(([url]) => String(url).endsWith('/api/menu'))).toBe(false);
  });

  it('are not shown to a normal user', async () => {
    showRail('/data-management/datasets', business(null));
    await screen.findByRole('link', { name: 'Help Desk', exact: true });
    expect(screen.queryByRole('link', { name: 'App Builder' })).toBeNull();
    expect(screen.queryByText('System')).toBeNull();
  });

  it('remain in the Administration workspace', async () => {
    auth.admin = true;
    showRail('/workflows', administration);
    await waitFor(() => expect(screen.getByRole('link', { name: 'App Builder' })).toBeTruthy());
  });
});
