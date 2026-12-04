import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ACLManagement from '../ACLManagement';

// Stable references, as the real hooks give: loadData depends on them.
const { auth, i18n } = vi.hoisted(() => ({
  auth: { getApiHeaders: () => ({}), getBackendUrl: () => '/fixture' },
  i18n: { translate: (_key: string, fallback: string) => fallback },
}));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../../hooks/useDynamicTranslation', () => ({ default: () => i18n }));
vi.mock('../../../DataManagement/DataSet/DatasetACLManager', () => ({ default: () => <div>acl-editor</div> }));
vi.mock('react-toastify', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

// Invented fixture: one restricted and one open dataset, one user.
const datasets = [
  { id: 1, name: 'orders', type: 'VIRTUAL', dataSourceName: 'warehouse', acl: [{ id: 9, groupName: 'Editors', accessType: 'READ' }] },
  { id: 2, name: 'reference', type: 'STATIC', dataSourceName: 'files', acl: [] },
];
const users = [{ id: 7, username: 'erin', email: 'erin@example.test', groupCount: 2 }];

beforeEach(() => {
  global.fetch = vi.fn((url: string) => Promise.resolve({
    ok: true,
    json: () => Promise.resolve(String(url).includes('user-context') ? users : datasets),
  })) as any;
});

const renderPage = () => render(<MemoryRouter><ACLManagement /></MemoryRouter>);

it('filters the datasets with the segmented control in the header', async () => {
  renderPage();
  const table = await screen.findByRole('table');
  expect(await within(table).findByText('orders')).toBeInTheDocument();
  expect(within(table).getByText('reference')).toBeInTheDocument();
  expect(within(table).getByText('Editors · READ')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Restricted 1' }));
  expect(within(table).getByText('orders')).toBeInTheDocument();
  expect(within(table).queryByText('reference')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Unrestricted 1' }));
  expect(within(table).queryByText('orders')).toBeNull();
  expect(within(table).getByText('reference')).toBeInTheDocument();
});

it('opens the manage dialog and switches to the simulator tab', async () => {
  renderPage();
  await screen.findByText('orders');
  fireEvent.click(screen.getAllByRole('button', { name: 'Manage' })[0]);
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByText('acl-editor')).toBeInTheDocument();
  fireEvent.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1)!);
  expect(screen.queryByRole('dialog')).toBeNull();

  fireEvent.click(screen.getByRole('tab', { name: 'Access simulator' }));
  const user = await screen.findByRole('button', { name: /erin/ });
  expect(user).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(user);
  expect(user).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getAllByRole('button', { name: 'Test' })[0]).toBeEnabled();
});
