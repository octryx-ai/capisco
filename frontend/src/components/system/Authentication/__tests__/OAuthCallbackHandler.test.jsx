/**
 * The OAuth return path: code and state go to the server unread, with the browser's cookie
 * (credentials); the session it answers is applied like a password login's.
 */
import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import axios from 'axios';

vi.mock('axios', () => ({ default: { get: vi.fn() } }));
vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../../../../hooks/useDynamicTranslation', () => {
  const translate = (_key, fallback) => fallback;
  return { default: () => ({ translate }) };
});
const auth = vi.hoisted(() => ({ value: {} }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth.value }));

import OAuthCallbackHandler from '../OAuthCallbackHandler';

let seq = 0;
const visit = (path = `/login/oauth2/code/google?code=c${++seq}&state=server-state`) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/login/oauth2/code/:providerId" element={<OAuthCallbackHandler />} />
      <Route path="/oauth2/authorize" element={<OAuthCallbackHandler />} />
      <Route path="/" element={<div>Start page</div>} />
      <Route path="/login" element={<div>Login page</div>} />
    </Routes>
  </MemoryRouter>
);

const answer = (data) => axios.get.mockResolvedValueOnce({ data });
const refuse = (status, data) => axios.get.mockRejectedValueOnce(Object.assign(new Error('refused'), { response: { status, data } }));

beforeEach(() => {
  axios.get.mockReset();
  auth.value = { getBackendUrl: () => 'http://backend.test', handleOAuthLoginSuccess: vi.fn(() => true) };
});

it('sends code and state unread to /oauth2/authorize with credentials and applies the session', async () => {
  const atob = vi.spyOn(window, 'atob');
  answer({ success: true, token: 'jwt-1', mustChangePassword: false, user: { id: 7, username: 'ada', roles: ['ROLE_USER'] } });
  visit('/login/oauth2/code/google?code=abc&state=opaque-server-state');
  await screen.findByText('Authentication successful! Redirecting.');
  expect(axios.get).toHaveBeenCalledExactlyOnceWith('http://backend.test/oauth2/authorize', {
    params: { code: 'abc', state: 'opaque-server-state' }, withCredentials: true
  });
  expect(atob).not.toHaveBeenCalled();
  expect(auth.value.handleOAuthLoginSuccess).toHaveBeenCalledWith('jwt-1',
    expect.objectContaining({ id: 7, username: 'ada', roles: ['ROLE_USER'], mustChangePassword: false }));
  expect(await screen.findByText('Start page', {}, { timeout: 2000 })).toBeInTheDocument();
});

it('the legacy /oauth2/authorize route is handled the same way', async () => {
  answer({ success: true, token: 'jwt-2', user: { id: 1, username: 'x', roles: [] } });
  visit('/oauth2/authorize?code=legacy&state=s');
  await screen.findByText('Authentication successful! Redirecting.');
  expect(axios.get.mock.calls[0][1].params).toEqual({ code: 'legacy', state: 's' });
});

it('a session that must change its password goes straight to the protected start (password-change screen)', async () => {
  answer({ success: true, token: 'jwt-3', mustChangePassword: true, user: { id: 2, username: 'new', roles: ['ROLE_USER'] } });
  visit();
  expect(await screen.findByText('Start page')).toBeInTheDocument();
  expect(auth.value.handleOAuthLoginSuccess).toHaveBeenCalledWith('jwt-3', expect.objectContaining({ mustChangePassword: true }));
});

it('409: the refusal is explained, no session is applied', async () => {
  refuse(409, { error: 'An account with this e-mail exists.' });
  visit();
  expect(await screen.findByText(/This sign-in was refused: an account with this identity already exists/)).toBeInTheDocument();
  expect(screen.getByText(/\(An account with this e-mail exists\.\)/)).toBeInTheDocument();
  expect(auth.value.handleOAuthLoginSuccess).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Return to Login' })).toBeInTheDocument();
});

it('other errors are reported generically, without the server text', async () => {
  refuse(400, { error: 'The sign-in could not be verified. Please start it again.' });
  visit();
  expect(await screen.findByText('Failed to process authentication')).toBeInTheDocument();
  expect(screen.queryByText(/could not be verified/)).not.toBeInTheDocument();
  expect(auth.value.handleOAuthLoginSuccess).not.toHaveBeenCalled();
});

it('without code or state nothing is sent', async () => {
  visit('/login/oauth2/code/google?code=only');
  expect(await screen.findByText('Missing required parameters (code or state)')).toBeInTheDocument();
  expect(axios.get).not.toHaveBeenCalled();
});

it('the code is handed over once, also when the effect runs again', async () => {
  answer({ success: true, token: 'jwt-4', user: { id: 3, username: 'y', roles: [] } });
  const path = '/login/oauth2/code/google?code=once&state=s';
  const first = visit(path);
  await screen.findByText('Authentication successful! Redirecting.');
  first.unmount();
  visit(path);
  await waitFor(() => expect(axios.get).toHaveBeenCalledTimes(1));
});
