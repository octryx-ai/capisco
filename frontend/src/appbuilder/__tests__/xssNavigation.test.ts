import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { navigateAction } from '../events/actions/NavigateAction';
import { openUrlAction } from '../events/actions/OpenUrlAction';
import eventManager from '../events/EventManager';

const context: any = { componentId: 'b', componentState: {}, globalState: { variables: {}, componentStates: {}, queryStates: {}, globals: {} } };
const realLocation = window.location;
let assigned: string[] = [];

beforeEach(() => {
  assigned = [];
  const fake: any = { origin: realLocation.origin, href: realLocation.href, pathname: '/', search: '', hash: '' };
  Object.defineProperty(fake, 'href', { get: () => realLocation.href, set: (v: string) => { assigned.push(v); } });
  Object.defineProperty(window, 'location', { configurable: true, value: fake });
  localStorage.setItem('auth_token', 'Bearer tok');
});
afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('navigation targets from data', () => {
  it('navigate refuses javascript:, data: and obfuscated schemes', async () => {
    for (const url of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', 'data:text/html,<script>1</script>', 'vbscript:x']) {
      await expect(navigateAction({ url } as any, context, null)).rejects.toThrow();
    }
    expect(assigned).toEqual([]);
  });

  it('navigate keeps relative, http(s), mailto and tel targets', async () => {
    for (const url of ['/appbuilder/5/view?id=1', 'https://example.org/x', 'mailto:a@example.org', 'tel:+15550100123']) {
      await navigateAction({ url } as any, context, null);
    }
    expect(assigned).toEqual(['/appbuilder/5/view?id=1', 'https://example.org/x', 'mailto:a@example.org', 'tel:+15550100123']);
  });

  it('openUrl refuses javascript:', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await expect(openUrlAction({ url: 'javascript:alert(1)' } as any, context, null)).rejects.toThrow();
    expect(open).not.toHaveBeenCalled();
  });
});

describe('page logout action', () => {
  it('redirectTo outside the application falls back to /login', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    for (const redirectTo of ['//evil.com', 'https://evil.com', '/\\evil.com', 'javascript:alert(1)']) {
      localStorage.setItem('auth_token', 'Bearer tok');
      await eventManager.executeAction({ id: 'l', actionType: 'logout', config: { redirectTo } } as any, context);
    }
    expect(assigned).toEqual(['/login', '/login', '/login', '/login']);
    expect(fetchMock).toHaveBeenCalled();
  });

  it('ends the session on the server before forgetting the token, and keeps in-app targets', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    await eventManager.executeAction({ id: 'l', actionType: 'logout', config: { redirectTo: '/bye?x=1' } } as any, context);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/auth\/logout$/);
    expect(init.method).toBe('POST');
    expect((init.headers as any).Authorization).toBe('Bearer tok');
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(assigned).toEqual(['/bye?x=1']);
  });
});
