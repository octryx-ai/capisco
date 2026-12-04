/**
 * Starting an OAuth sign-in: the server prepares state and PKCE (bound to the browser by cookie) and
 * answers the provider URL; the page builds no state of its own.
 */
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, options) => options?.defaultValue ?? key, i18n: { language: 'en' } })
}));
vi.mock('../../../hooks/useDynamicTranslation', () => {
  const translate = (_key, fallback) => fallback;
  return { default: () => ({ translate }) };
});
vi.mock('../../../services/authService', () => ({
  default: {
    getOAuthProviders: vi.fn(async () => ({
      data: [
        {
          id: 42,
          name: 'Acme ID',
          type: 'OIDC',
          enabled: true,
          clientId: 'client',
          authorizationUri: 'https://idp.example/auth',
          redirectUri: '{baseUrl}/login/oauth2/code/acme'
        }
      ]
    }))
  }
}));
vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({
    login: vi.fn(),
    error: null,
    clearError: vi.fn(),
    getBackendUrl: () => 'http://backend.test',
    loginOptions: { localLogin: true }
  })
}));

import LoginPage from '../LoginPage';

const realLocation = window.location;
let assign;

beforeEach(() => {
  assign = vi.fn();
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: { ...realLocation, origin: 'https://capisco.example', pathname: '/login', href: 'https://capisco.example/login', assign }
  });
});

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, writable: true, value: realLocation });
  vi.unstubAllGlobals();
});

const draw = () =>
  render(
    <MemoryRouter initialEntries={['/login']}>
      <LoginPage />
    </MemoryRouter>
  );

it('asks the server to prepare the sign-in with credentials and goes to the URL it answers', async () => {
  const btoa = vi.spyOn(window, 'btoa');
  const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ authorizationUrl: 'https://idp.example/auth?state=server' }) }));
  vi.stubGlobal('fetch', fetch);
  draw();
  fireEvent.click(await screen.findByRole('button', { name: /Acme ID/ }));
  await waitFor(() => expect(assign).toHaveBeenCalledWith('https://idp.example/auth?state=server'));
  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    'http://backend.test/api/auth/prepare-oauth-login/42',
    expect.objectContaining({
      method: 'POST',
      credentials: 'include'
    })
  );
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ baseUrl: 'https://capisco.example' });
  expect(btoa).not.toHaveBeenCalled();
});

it('a refused start shows an error and stays on the page', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false, status: 404, json: async () => ({ error: 'Provider not found' }) }))
  );
  draw();
  fireEvent.click(await screen.findByRole('button', { name: /Acme ID/ }));
  expect(await screen.findByText('Failed to initiate OAuth login. Please try again later.')).toBeInTheDocument();
  expect(assign).not.toHaveBeenCalled();
});
