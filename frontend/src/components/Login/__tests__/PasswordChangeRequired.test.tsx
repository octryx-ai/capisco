/**
 * The forced password change: while the session carries the flag, every
 * protected route shows only the password-change screen; a successful change
 * opens the app at the route that was asked for.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Link } from 'react-router-dom';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback?: string, options?: Record<string, unknown>) =>
      String(fallback ?? _key).replace(/{{(\w+)}}/g, (_m, name) => String(options?.[name] ?? '')),
    i18n: { language: 'en' }
  })
}));

type Result = { ok: boolean; code?: string | null };
const auth = vi.hoisted(() => ({
  value: {} as {
    isAuthenticated: boolean;
    loading: boolean;
    user: { username: string; mustChangePassword: boolean };
    changePassword: (current: string, next: string) => Promise<Result>;
    logout: () => void;
  }
}));

vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth.value }));

import { ProtectedRoute } from '../../ProtectedRoute';

const app = (path: string) => (
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<div>App home <Link to="/users">Users</Link></div>} />
        <Route path="/users" element={<div>User administration</div>} />
      </Route>
    </Routes>
  </MemoryRouter>
);

const fill = (current: string, next: string, confirm = next) => {
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: current } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: next } });
  fireEvent.change(screen.getByLabelText('Repeat new password'), { target: { value: confirm } });
  fireEvent.click(screen.getByRole('button', { name: /Set password and continue/ }));
};

beforeEach(() => {
  auth.value = {
    isAuthenticated: true,
    loading: false,
    user: { username: 'admin', mustChangePassword: true },
    changePassword: vi.fn(async () => ({ ok: true })),
    logout: vi.fn()
  };
});

describe('PasswordChangeRequired', () => {
  it('shows only the password screen while the flag is set', () => {
    render(app('/'));
    expect(screen.getByRole('heading', { name: 'Set a new password' })).toBeInTheDocument();
    expect(screen.queryByText(/App home/)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('blocks every other route as well', () => {
    render(app('/users'));
    expect(screen.getByRole('heading', { name: 'Set a new password' })).toBeInTheDocument();
    expect(screen.queryByText('User administration')).toBeNull();
  });

  it('refuses a short or mismatching password before asking the server', () => {
    render(app('/'));
    fill('admin', 'too-short');
    expect(screen.getByRole('alert')).toHaveTextContent('The new password needs at least 12 characters.');
    fill('admin', 'a-long-enough-secret', 'something-else-here');
    expect(screen.getByRole('alert')).toHaveTextContent('The two new passwords do not match.');
    expect(auth.value.changePassword).not.toHaveBeenCalled();
  });

  it('shows the server refusal and stays on the screen', async () => {
    auth.value.changePassword = vi.fn(async () => ({ ok: false, code: 'CURRENT_PASSWORD_WRONG' }));
    render(app('/'));
    fill('wrong', 'a-long-enough-secret');
    expect(await screen.findByRole('alert')).toHaveTextContent('The current password is not correct.');
    expect(screen.queryByText(/App home/)).toBeNull();
  });

  it('continues to the requested route after a successful change', async () => {
    const view = render(app('/users'));
    auth.value.changePassword = vi.fn(async () => {
      auth.value = { ...auth.value, user: { username: 'admin', mustChangePassword: false } };
      view.rerender(app('/users'));
      return { ok: true };
    });
    fill('admin', 'a-long-enough-secret');
    await waitFor(() => expect(screen.getByText('User administration')).toBeInTheDocument());
    expect(auth.value.changePassword).toHaveBeenCalledWith('admin', 'a-long-enough-secret');
    expect(screen.queryByRole('heading', { name: 'Set a new password' })).toBeNull();
  });

  it('offers signing out instead', () => {
    render(app('/'));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(auth.value.logout).toHaveBeenCalled();
  });
});
