import { afterEach, describe, expect, it, vi } from 'vitest';
import { earlyFetch, takeEarly } from '../earlyResponses';

/**
 * index.html asks for the session, texts and page layout before the app starts. The app must take each
 * answer once, only while fresh and only when it succeeded - otherwise it asks the server itself.
 */
describe('early answers', () => {
  const w = window;
  const answer = (body, ok = true) => ({ at: Date.now(), promise: Promise.resolve({ ok, status: ok ? 200 : 401, type: 'application/json', body }) });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete w.__capiscoEarly;
    delete w.__APP_BACKEND_URL__;
  });

  it('serves the early answer once, matched by method and path below the backend', async () => {
    w.__APP_BACKEND_URL__ = 'https://host/capisco';
    w.__capiscoEarly = { 'GET /api/appbuilder/v2/pages/7/layout?published=true': answer('{"id":7}') };
    const network = vi.fn(async () => new Response('{"id":"network"}'));
    vi.stubGlobal('fetch', network);

    const first = await earlyFetch('https://host/capisco/api/appbuilder/v2/pages/7/layout?published=true', { headers: {} });
    expect(await first.json()).toEqual({ id: 7 });
    expect(network).not.toHaveBeenCalled();

    const second = await earlyFetch('https://host/capisco/api/appbuilder/v2/pages/7/layout?published=true', { headers: {} });
    expect(await second.json()).toEqual({ id: 'network' });
    expect(network).toHaveBeenCalledTimes(1);
  });

  it('a failed or stale early answer falls back to the server', async () => {
    w.__capiscoEarly = {
      'POST /api/auth/trusted-session': answer('', false),
      'GET /api/menu': { ...answer('[]'), at: Date.now() - 60000 },
    };
    const network = vi.fn(async () => new Response('{"token":"t"}'));
    vi.stubGlobal('fetch', network);

    expect(await (await earlyFetch('/api/auth/trusted-session', { method: 'POST' })).json()).toEqual({ token: 't' });
    expect(takeEarly('GET', '/api/menu')).toBeNull();
    expect(network).toHaveBeenCalledWith('/api/auth/trusted-session', { method: 'POST' });
  });

  it('a different method does not take the answer', () => {
    w.__capiscoEarly = { 'POST /api/auth/trusted-session': answer('{}') };
    expect(takeEarly('GET', '/api/auth/trusted-session')).toBeNull();
    expect(w.__capiscoEarly['POST /api/auth/trusted-session']).toBeDefined();
  });
});
