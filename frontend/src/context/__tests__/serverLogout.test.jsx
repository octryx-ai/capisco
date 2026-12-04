import React from 'react';
import {act, cleanup, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
const http = vi.hoisted(() => ({get: vi.fn(async () => ({data: {core: {'x.y': 'z'}}}))}));
vi.mock('axios', () => ({default: {get: http.get}}));
vi.mock('../../utils/logger', () => ({devLog: vi.fn(), errorLog: vi.fn()}));
import {clearTranslationSession} from '../../i18n';
import {AuthProvider, useAuth} from '../AuthContext';

const response = (data, ok = true, status = ok ? 200 : 400) => ({ok, status, statusText: '', json: async () => data});
let auth;
function Probe() {
  auth = useAuth();
  return <span>{auth.isAuthenticated ? 'Signed in' : 'Signed out'}{auth.error ? ` error: ${auth.error}` : ''}</span>;
}
const calls = (suffix) => fetch.mock.calls.filter(([url]) => String(url).endsWith(suffix));

beforeEach(() => {
  cleanup(); clearTranslationSession(); localStorage.clear(); window.__APP_AUTH_MODE__ = undefined;
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const u = String(url);
    if (u.endsWith('/login-options')) return response({localLoginEnabled: true, trustedHeaderEnabled: false});
    if (u.endsWith('/api/auth/login')) return response({token: 't1', id: 1, username: 'u', roles: [], groups: []});
    if (u.endsWith('/api/auth/logout')) return response(null, true, 204);
    return response({}, false, 404);
  }));
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {cleanup(); clearTranslationSession(); vi.unstubAllGlobals(); vi.restoreAllMocks();});

describe('sign-out', () => {
  it('revokes the session on the server with the token, then forgets it', async () => {
    render(<AuthProvider><Probe/></AuthProvider>);
    await act(async () => {await auth.login('u', 'secret-password');});
    expect(await screen.findByText('Signed in')).toBeInTheDocument();
    await act(async () => {auth.logout();});
    const [call] = calls('/api/auth/logout');
    expect(call[1].method).toBe('POST');
    expect(call[1].headers.Authorization).toBe('Bearer t1');
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(screen.getByText('Signed out')).toBeInTheDocument();
  });

  it('a refused sign-in does not call the server logout, and 429 says to wait', async () => {
    fetch.mockImplementation(async (url) => {
      const u = String(url);
      if (u.endsWith('/login-options')) return response({localLoginEnabled: true, trustedHeaderEnabled: false});
      if (u.endsWith('/api/auth/login')) return response({message: 'Too many', code: 'RATE_LIMITED'}, false, 429);
      return response({}, false, 404);
    });
    render(<AuthProvider><Probe/></AuthProvider>);
    await act(async () => {await auth.login('u', 'x');});
    expect(await screen.findByText(/Too many sign-in attempts/)).toBeInTheDocument();
    expect(calls('/api/auth/logout')).toHaveLength(0);
  });
});
