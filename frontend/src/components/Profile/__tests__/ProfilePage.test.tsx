/**
 * The profile page asks the server rather than the session context (which lacks the tenant right after sign-in), and
 * every DataAccess state gets a sentence. Tested with invented accounts and tenants.
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  // As i18next does: without a row in the database the English default of the
  // call is what the user reads.
  useTranslation: () => ({
    t: (_key: string, fallback?: string) => fallback ?? _key,
    i18n: { language: 'es' }
  })
}));

vi.mock('react-router-dom', () => ({
  useOutletContext: () => ({ setActiveMenu: () => {} })
}));

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({
    user: sessionUser,
    getApiHeaders: () => ({}),
    getBackendUrl: () => 'http://backend.invalid'
  })
}));

import ProfilePage from '../ProfilePage';

let sessionUser: unknown = null;

/** What /api/auth/me answers - the invented account of an invented tenant. */
const serverAnswer = (overrides: Record<string, unknown> = {}) => ({
  id: 1001,
  username: 'r.vasquez',
  email: 'r.vasquez@example.invalid',
  roles: ['ROLE_USER'],
  groups: [],
  tenant: { id: 9001, name: 'Northwind Retail' },
  tenantAccess: 'SUBTREE',
  ...overrides
});

const answersWith = (body: unknown, ok = true) => {
  (globalThis as { fetch?: unknown }).fetch = vi.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 500,
    json: async () => body
  });
};

beforeEach(() => {
  sessionUser = null;
  vi.restoreAllMocks();
});

describe('ProfilePage', () => {
  it('shows name, roles and tenant as the server reports them', async () => {
    answersWith(serverAnswer());
    render(<ProfilePage />);

    expect(await screen.findByTestId('profile-name')).toHaveTextContent('r.vasquez');
    // ROLE_ is how the server spells authority, not a word anybody says.
    expect(screen.getByTestId('profile-roles').textContent).toBe('USER');
    expect(screen.getByTestId('profile-tenant')).toHaveTextContent('Northwind Retail');
  });

  it('reads the server even when the session context already holds a user', async () => {
    // The case that made this page fetch: after a sign-in the context carries
    // no tenant at all. A page reading only the context would show nothing.
    sessionUser = { username: 'r.vasquez', roles: ['ROLE_USER'], tenantAccess: 'SUBTREE' };
    answersWith(serverAnswer());
    render(<ProfilePage />);

    expect(await screen.findByTestId('profile-tenant')).toHaveTextContent('Northwind Retail');
  });

  it('explains the subtree rule instead of printing the enum', async () => {
    answersWith(serverAnswer());
    render(<ProfilePage />);

    const access = await screen.findByTestId('profile-access');
    expect(access.textContent).toContain('your own tenant');
    expect(access.textContent).not.toContain('SUBTREE');
  });

  it('explains an unrestricted view for an administrator', async () => {
    answersWith(serverAnswer({ roles: ['ROLE_ADMIN'], tenantAccess: 'ALL' }));
    render(<ProfilePage />);

    const access = await screen.findByTestId('profile-access');
    expect(access.textContent).toContain('administrator');
    expect(access.textContent).not.toContain('ALL');
  });

  it('writes a sentence where a user has no tenant, not an empty field', async () => {
    // The server answers name "master" and no id for such a user. Printing
    // that name would tell them they belong to a tenant that they do not.
    answersWith(serverAnswer({ tenant: { id: null, name: 'master' }, tenantAccess: 'NO_TENANT_ASSIGNED' }));
    render(<ProfilePage />);

    const tenant = await screen.findByTestId('profile-tenant');
    expect(tenant.textContent).toContain('No tenant is assigned');
    expect(tenant.textContent).not.toContain('master');
    expect(screen.getByTestId('profile-access').textContent).toContain('No tenant is assigned');
  });

  it('names the missing data id as its own reason', async () => {
    answersWith(serverAnswer({ tenantAccess: 'NO_DATA_ID' }));
    render(<ProfilePage />);

    expect((await screen.findByTestId('profile-access')).textContent).toContain('no data ID');
  });

  it('admits it does not know rather than inventing a reassurance', async () => {
    // A state this page has never heard of. Saying "you see everything" here
    // would be the one answer that can be wrong in the dangerous direction.
    answersWith(serverAnswer({ tenantAccess: 'SOMETHING_NEW' }));
    render(<ProfilePage />);

    const access = await screen.findByTestId('profile-access');
    expect(access.textContent).toContain('could not be determined');
  });

  it('shows the language in its own name', async () => {
    answersWith(serverAnswer());
    render(<ProfilePage />);

    expect(await screen.findByTestId('profile-language')).toHaveTextContent('español');
  });

  it('falls back to the last known picture and says so when the server is down', async () => {
    sessionUser = { username: 'r.vasquez', roles: ['ROLE_USER'], tenantAccess: 'SUBTREE' };
    (globalThis as { fetch?: unknown }).fetch = vi.fn().mockRejectedValue(new Error('offline'));
    render(<ProfilePage />);

    await waitFor(() => expect(screen.getByTestId('profile-name')).toHaveTextContent('r.vasquez'));
    expect(screen.getByRole('status').textContent).toContain('last sign-in');
  });
});
