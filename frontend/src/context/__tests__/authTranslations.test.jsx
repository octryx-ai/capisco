import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useTranslation } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const http = vi.hoisted(() => ({ get: vi.fn(async () => ({ data: { translation: { 'public.signIn': 'Sign in' } } })) }));
vi.mock('axios', () => ({ default: { get: http.get } }));
vi.mock('../../utils/logger', () => ({ devLog: vi.fn(), errorLog: vi.fn() }));
import i18n, { clearTranslationSession, confirmTranslationSession, loadLanguageTranslations } from '../../i18n';
import { AuthProvider, useAuth } from '../AuthContext';
import TranslationService from '../../services/TranslationService';

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};
const response = (data, ok = true, status = ok ? 200 : 401) => ({ ok, status, statusText: ok ? 'OK' : 'Unauthorized', json: async () => data });
const bundle = (identity = 'A') => ({ core: { 'parameterform.false': 'No', 'parameterform.choose': 'Choose', 'private.identity': identity } });
const session = (username = 'A') => ({
  token: `token-${username}`,
  id: username,
  username,
  roles: ['EDITOR'],
  groups: ['group-a'],
  tenantAccess: { tenantIds: [57] }
});
let auth;
function Probe() {
  auth = useAuth();
  const { t } = useTranslation();
  return (
    <>
      <span>{auth.loading ? 'Pending' : auth.isAuthenticated ? `Ready ${auth.user.username}` : 'Signed out'}</span>
      {!auth.loading && auth.isAuthenticated && (
        <span>
          {t('parameterform.false')} / {t('parameterform.choose')}
        </span>
      )}
      {!auth.loading && !auth.isAuthenticated && <span>{t('public.signIn', 'Sign in')}</span>}
    </>
  );
}
const mount = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
beforeEach(async () => {
  cleanup();
  clearTranslationSession();
  localStorage.clear();
  window.__APP_AUTH_MODE__ = 'trusted';
  http.get.mockReset();
  http.get.mockImplementation(async () => ({ data: bundle() }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async url => (String(url).endsWith('/trusted-session') ? response(session()) : response({ localLoginEnabled: false, trustedHeaderEnabled: true })))
  );
  await i18n.changeLanguage('en');
  http.get.mockClear();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  clearTranslationSession();
  delete window.__APP_AUTH_MODE__;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('confirmed auth and real i18next bundle lifecycle', () => {
  it('signed out nothing is requested - no public bootstrap, not even with an unverified stored bearer', async () => {
    // Nothing without a sign-in: the server answers texts only after a sign-in.
    localStorage.setItem('auth_token', 'Bearer expired');
    http.get.mockResolvedValue({ data: { translation: { 'public.signIn': 'Sign in' }, core: { 'private.identity': 'UNVERIFIED' } } });
    expect(await loadLanguageTranslations('fr-CA')).toBe(false);
    await act(async () => {
      await i18n.changeLanguage('fr');
    });
    expect(http.get).not.toHaveBeenCalled();
    expect(i18n.exists('private.identity', { lng: 'fr', ns: 'core' })).toBe(false);
    expect(i18n.exists('private.identity', { lng: 'fr', ns: 'translation' })).toBe(false);
  });

  it('the login page shows its built-in texts without any translation request', async () => {
    window.__APP_AUTH_MODE__ = undefined;
    fetch.mockImplementation(async url =>
      String(url).endsWith('/login-options') ? response({ localLoginEnabled: true, trustedHeaderEnabled: false }) : response({}, false)
    );
    mount();
    expect(await screen.findByText('Sign in')).toBeInTheDocument();
    expect(screen.getByText('Signed out')).toBeInTheDocument();
    expect(http.get).not.toHaveBeenCalled();
    // Reachability is login-options now - /api/hello needs a sign-in.
    expect(fetch.mock.calls.some(([url]) => String(url).endsWith('/hello'))).toBe(false);
  });

  it('fresh trusted bootstrap waits for confirmed private core before exposing typed field labels', async () => {
    const translations = deferred();
    http.get.mockReturnValue(translations.promise);
    mount();
    await waitFor(() => expect(http.get).toHaveBeenCalledWith(expect.stringContaining('authenticated=true'), { headers: { Authorization: 'Bearer token-A' } }));
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.queryByText('Ready A')).toBeNull();
    await act(async () => {
      translations.resolve({ data: bundle() });
    });
    expect(await screen.findByText('Ready A')).toBeInTheDocument();
    expect(screen.getByText('No / Choose')).toBeInTheDocument();
    expect(auth.user.roles).toEqual(['EDITOR']);
    expect(auth.user.groups).toEqual(['group-a']);
  });

  it('keeps a valid SSO token through translation 503 and retries only bundle loading', async () => {
    http.get.mockRejectedValue(new Error('503'));
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('Translations could not be loaded.');
    expect(localStorage.getItem('auth_token')).toBe('Bearer token-A');
    const authRequests = fetch.mock.calls.filter(([url]) => String(url).endsWith('/trusted-session')).length;
    http.get.mockResolvedValue({ data: bundle() });
    fireEvent.click(screen.getByRole('button', { name: 'Retry translations' }));
    expect(await screen.findByText('Ready A')).toBeInTheDocument();
    expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/trusted-session'))).toHaveLength(authRequests);
  });

  it('verifies an existing bearer with me before loading private translations', async () => {
    window.__APP_AUTH_MODE__ = undefined;
    localStorage.setItem('auth_token', 'Bearer old-token');
    localStorage.setItem('user_data', JSON.stringify(session('Stored')));
    const me = deferred();
    fetch.mockImplementation(async url =>
      String(url).endsWith('/me')
        ? me.promise
        : String(url).endsWith('/hello')
          ? response({})
          : response({ localLoginEnabled: true, trustedHeaderEnabled: false })
    );
    mount();
    await waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).endsWith('/me'))).toBe(true));
    expect(http.get).not.toHaveBeenCalled();
    await act(async () => {
      me.resolve(response({ username: 'Verified', roles: ['USER'] }));
    });
    expect(await screen.findByText('Ready Verified')).toBeInTheDocument();
    expect(http.get).toHaveBeenCalledWith(expect.stringContaining('authenticated=true'), { headers: { Authorization: 'Bearer old-token' } });
  });

  it('a language without texts shows English instead of failing the sign-in', async () => {
    fetch.mockResolvedValue(response({}, false));
    mount();
    await screen.findByText('Signed out');
    await act(async () => {
      await i18n.changeLanguage('de');
    });
    // a fresh installation has English only: German comes back empty
    http.get.mockImplementation(async (url) => ({ data: String(url).includes('/de') ? {} : bundle('English') }));
    fetch.mockResolvedValue(response(session('Fresh')));
    await act(async () => {
      expect(await auth.login('Fresh', 'test-only')).toBe(true);
    });
    expect(await screen.findByText('Ready Fresh')).toBeInTheDocument();
    expect(screen.getByText('No / Choose')).toBeInTheDocument();
  });

  it('password login loads core after a signed-out start and retains language and roles', async () => {
    fetch.mockResolvedValue(response({}, false));
    mount();
    await screen.findByText('Signed out');
    await act(async () => {
      await i18n.changeLanguage('fr');
    });
    http.get.mockResolvedValue({ data: { core: { 'parameterform.false': 'Non', 'parameterform.choose': 'Choisir' } } });
    fetch.mockResolvedValue(response(session('Password')));
    await act(async () => {
      expect(await auth.login('Password', 'test-only')).toBe(true);
    });
    expect(await screen.findByText('Ready Password')).toBeInTheDocument();
    expect(screen.getByText('Non / Choisir')).toBeInTheDocument();
    expect(i18n.language).toBe('fr');
    expect(auth.hasRole('EDITOR')).toBe(true);
  });

  it('logout clears every language, core alias and dynamic private namespace, rejecting late results', async () => {
    mount();
    await screen.findByText('Ready A');
    i18n.addResourceBundle('fr', 'core', { 'private.secret': 'A' });
    i18n.addResourceBundle('fr', 'translation', { 'private.secret': 'A' });
    i18n.addResourceBundle('en', 'private-ns', { secret: 'A' });
    const late = deferred();
    http.get.mockReturnValue(late.promise);
    let pending;
    await act(async () => {
      pending = loadLanguageTranslations('fr');
      auth.logout();
    });
    await act(async () => {
      late.resolve({ data: { core: { 'private.secret': 'LATE' } } });
      await pending;
    });
    expect(screen.getByText('Signed out')).toBeInTheDocument();
    for (const [lng, ns] of [
      ['fr', 'core'],
      ['fr', 'translation'],
      ['en', 'private-ns']
    ])
      expect(i18n.hasResourceBundle(lng, ns)).toBe(false);
  });

  it('after logout nothing is reloaded and no private resource remains', async () => {
    mount();
    await screen.findByText('Ready A');
    i18n.addResourceBundle('fr', 'core', { 'private.secret': 'A' });
    i18n.addResourceBundle('en', 'private-ns', { secret: 'A' });
    http.get.mockClear();
    await act(async () => {
      auth.logout();
    });
    expect(await screen.findByText('Sign in')).toBeInTheDocument();
    expect(screen.getByText('Signed out')).toBeInTheDocument();
    expect(http.get).not.toHaveBeenCalled();
    expect(localStorage.getItem('auth_token')).toBeNull();
    for (const [lng, ns] of [
      ['fr', 'core'],
      ['en', 'core'],
      ['en', 'private-ns']
    ])
      expect(i18n.hasResourceBundle(lng, ns)).toBe(false);
    expect(i18n.exists('private.identity', { lng: 'en', ns: 'translation' })).toBe(false);
  });

  it('an older account bundle cannot overwrite the new confirmed account', async () => {
    const old = deferred();
    http.get.mockReturnValueOnce(old.promise);
    const first = confirmTranslationSession('Bearer account-A');
    http.get.mockResolvedValue({ data: bundle('B') });
    expect(await confirmTranslationSession('Bearer account-B')).toBe(true);
    old.resolve({ data: bundle('A') });
    expect(await first).toBe(false);
    expect(i18n.t('private.identity', { ns: 'core', keySeparator: false })).toBe('B');
    expect(i18n.t('private.identity', { ns: 'translation', keySeparator: false })).toBe('B');
  });

  it('keeps authenticated translation exports scoped to the confirmed identity', async () => {
    await confirmTranslationSession('Bearer export-identity');
    http.get.mockClear();
    await TranslationService.fetchAndFormatTranslations('en');
    expect(http.get).toHaveBeenCalledWith(expect.stringContaining('authenticated=true'), { headers: { Authorization: 'Bearer export-identity' } });
    clearTranslationSession();
    localStorage.setItem('auth_token', 'Bearer stale-export');
    http.get.mockClear();
    await TranslationService.fetchAndFormatTranslations('en');
    expect(http.get).toHaveBeenCalledWith(expect.stringContaining('authenticated=false'), { headers: {} });
  });

  it('keeps offline cached auth and the token while presenting a clear connection retry without private bundles', async () => {
    localStorage.setItem('auth_token', 'Bearer cached');
    localStorage.setItem('user_data', JSON.stringify(session('Cached')));
    fetch.mockRejectedValue(new Error('offline'));
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('server cannot be reached');
    expect(screen.getByRole('button', { name: 'Retry connection' })).toBeInTheDocument();
    expect(localStorage.getItem('auth_token')).toBe('Bearer cached');
    expect(auth.isAuthenticated).toBe(true);
    expect(http.get).not.toHaveBeenCalled();
    expect(i18n.hasResourceBundle('en', 'core')).toBe(false);
  });

  it('OAuth remains synchronous and ends initial loading while rejecting the old me failure', async () => {
    window.__APP_AUTH_MODE__ = undefined;
    localStorage.setItem('auth_token', 'Bearer old');
    const me = deferred();
    fetch.mockImplementation(async url =>
      String(url).endsWith('/me')
        ? me.promise
        : String(url).endsWith('/hello')
          ? response({})
          : response({ localLoginEnabled: true, trustedHeaderEnabled: false })
    );
    mount();
    await waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).endsWith('/me'))).toBe(true));
    await act(async () => {
      expect(auth.handleOAuthLoginSuccess('oauth-new', session('OAuth'))).toBe(true);
    });
    expect(await screen.findByText('Ready OAuth')).toBeInTheDocument();
    await act(async () => {
      me.resolve(response({}, false));
    });
    expect(screen.getByText('Ready OAuth')).toBeInTheDocument();
    expect(localStorage.getItem('auth_token')).toBe('Bearer oauth-new');
  });

  it('rejects an invalid stored bearer without loading private core', async () => {
    localStorage.setItem('auth_token', 'Bearer invalid');
    localStorage.setItem('user_data', JSON.stringify(session('Invalid')));
    fetch.mockResolvedValue(response({}, false));
    mount();
    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(http.get.mock.calls.some(([url]) => String(url).includes('authenticated=true'))).toBe(false);
    expect(i18n.hasResourceBundle('en', 'core')).toBe(false);
  });

  it('invalid stored auth cannot load private bundles and a late trusted response cannot undo logout', async () => {
    localStorage.setItem('auth_token', 'Bearer stale');
    localStorage.setItem('user_data', JSON.stringify(session('Old')));
    const trusted = deferred();
    fetch.mockImplementation(async url => (String(url).endsWith('/trusted-session') ? trusted.promise : response({})));
    mount();
    await act(async () => {
      auth.logout();
      trusted.resolve(response(session('Late')));
    });
    await screen.findByText('Signed out');
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(http.get.mock.calls.some(([url]) => String(url).includes('authenticated=true'))).toBe(false);
  });
});
