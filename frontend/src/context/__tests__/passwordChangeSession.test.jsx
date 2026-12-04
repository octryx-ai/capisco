import React from 'react';
import {act, cleanup, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
const http = vi.hoisted(() => ({get: vi.fn(async () => ({data: {core: {'x.y': 'z'}}}))}));
vi.mock('axios', () => ({default: {get: http.get}}));
vi.mock('../../utils/logger', () => ({devLog: vi.fn(), errorLog: vi.fn()}));
import {clearTranslationSession} from '../../i18n';
import {AuthProvider, useAuth} from '../AuthContext';

const response = (data, ok = true, status = ok ? 200 : 400) => ({ok, status, statusText: ok ? 'OK' : 'Bad Request', json: async () => data});
const session = (token, mustChangePassword) => ({token, id: 1, username: 'admin', roles: ['ROLE_ADMIN'], groups: [], tenantAccess: 'ALL', mustChangePassword});
let auth;
function Probe() {
  auth = useAuth();
  return <span>{auth.isAuthenticated ? `flag ${String(auth.user?.mustChangePassword)}` : 'Signed out'}</span>;
}

beforeEach(() => {
  cleanup(); clearTranslationSession(); localStorage.clear(); window.__APP_AUTH_MODE__ = undefined;
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const u = String(url);
    if (u.endsWith('/login-options')) return response({localLoginEnabled: true, trustedHeaderEnabled: false});
    if (u.endsWith('/api/auth/login')) return response(session('first', true));
    if (u.endsWith('/api/auth/change-password')) return response(session('second', false));
    return response({}, false, 404);
  }));
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {cleanup(); clearTranslationSession(); vi.unstubAllGlobals(); vi.restoreAllMocks();});

describe('password change in the session', () => {
  it('keeps the flag from the login and clears it with the token of the change', async () => {
    render(<AuthProvider><Probe/></AuthProvider>);
    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    await act(async () => {await auth.login('admin', 'admin');});
    expect(await screen.findByText('flag true')).toBeInTheDocument();
    expect(localStorage.getItem('auth_token')).toBe('Bearer first');

    let result;
    await act(async () => {result = await auth.changePassword('admin', 'a-long-enough-secret');});
    expect(result).toEqual({ok: true});
    const call = fetch.mock.calls.find(([url]) => String(url).endsWith('/change-password'));
    expect(call[1].headers.Authorization).toBe('Bearer first');
    expect(JSON.parse(call[1].body)).toEqual({currentPassword: 'admin', newPassword: 'a-long-enough-secret'});
    await waitFor(() => expect(screen.getByText('flag false')).toBeInTheDocument());
    expect(localStorage.getItem('auth_token')).toBe('Bearer second');
  });

  it('returns the refusal code and keeps the session', async () => {
    fetch.mockImplementation(async (url) => {
      const u = String(url);
      if (u.endsWith('/login-options')) return response({localLoginEnabled: true, trustedHeaderEnabled: false});
      if (u.endsWith('/api/auth/login')) return response(session('first', true));
      return response({code: 'PASSWORD_TOO_SHORT', message: 'short'}, false);
    });
    render(<AuthProvider><Probe/></AuthProvider>);
    await act(async () => {await auth.login('admin', 'admin');});
    let result;
    await act(async () => {result = await auth.changePassword('admin', 'short');});
    expect(result).toEqual({ok: false, code: 'PASSWORD_TOO_SHORT', message: 'short'});
    expect(screen.getByText('flag true')).toBeInTheDocument();
    expect(localStorage.getItem('auth_token')).toBe('Bearer first');
  });
});
