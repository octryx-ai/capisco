import { afterEach, describe, expect, it, vi } from 'vitest';

async function load(base) {
  vi.resetModules();
  window.__APP_BASE_PATH__ = base;
  delete window.__APP_BASE_SHIM__;
  return import('../basePath');
}

describe('basePath', () => {
  const originalFetch = window.fetch;
  const originalOpen = XMLHttpRequest.prototype.open;

  afterEach(() => {
    window.fetch = originalFetch;
    XMLHttpRequest.prototype.open = originalOpen;
    delete window.__APP_BASE_PATH__;
    delete window.__APP_BASE_SHIM__;
  });

  it('changes nothing when served at the root', async () => {
    const m = await load('');
    expect(m.BASE_PATH).toBe('');
    expect(m.withBase('/api/menu')).toBe('/api/menu');
    expect(m.appUrl('/login')).toBe('/login');
    expect(m.stripBase('/sample-module')).toBe('/sample-module');
  });

  it('prefixes backend paths and app navigation under a sub-path', async () => {
    const m = await load('/apps/demo/');
    expect(m.BASE_PATH).toBe('/apps/demo');
    expect(m.withBase('/api/menu')).toBe('/apps/demo/api/menu');
    expect(m.withBase('/module-ui/sample-module/bundle.js')).toBe('/apps/demo/module-ui/sample-module/bundle.js');
    // Full URLs (backendUrl already carries the base) and app routes stay as they are.
    expect(m.withBase('http://host/apps/demo/api/menu')).toBe('http://host/apps/demo/api/menu');
    expect(m.withBase('/sample-module')).toBe('/sample-module');
    expect(m.appUrl('/login')).toBe('/apps/demo/login');
    expect(m.appUrl('/apps/demo/login')).toBe('/apps/demo/login');
    expect(m.appUrl('https://example.org/x')).toBe('https://example.org/x');
    expect(m.stripBase('/apps/demo/sample-module')).toBe('/sample-module');
    expect(m.stripBase('/apps/demo')).toBe('/');
  });

  it('routes plain fetch("/api/...") through the base', async () => {
    const seen = [];
    window.fetch = (input) => { seen.push(input); return Promise.resolve(new Response('{}')); };
    await load('/apps/demo');
    await window.fetch('/api/menu');
    await window.fetch('/assets/x.js');
    expect(seen).toEqual(['/apps/demo/api/menu', '/assets/x.js']);
  });

  it('routes XMLHttpRequest (axios) through the base', async () => {
    const seen = [];
    XMLHttpRequest.prototype.open = function open(method, url) { seen.push(url); };
    await load('/apps/demo');
    new XMLHttpRequest().open('GET', '/api/auth/me');
    expect(seen).toEqual(['/apps/demo/api/auth/me']);
  });
});

it('preserves query/hash and never doubles a prefixed path or changes external URLs',async()=>{
 const originalFetch=window.fetch,originalOpen=XMLHttpRequest.prototype.open;
 const {appUrl}=await load('/capisco/');
 expect(appUrl('/appbuilder/26/view?decision=0#chart')).toBe('/capisco/appbuilder/26/view?decision=0#chart');
 expect(appUrl('/capisco?x=1#top')).toBe('/capisco?x=1#top');
 expect(appUrl('/capisco#top')).toBe('/capisco#top');
 expect(appUrl('/capisco/appbuilder/26/view?x=1')).toBe('/capisco/appbuilder/26/view?x=1');
 for(const url of ['https://example.org/x?y=1#h','//example.org/x','mailto:x@example.org'])expect(appUrl(url)).toBe(url);
 window.fetch=originalFetch;XMLHttpRequest.prototype.open=originalOpen;delete window.__APP_BASE_PATH__;delete window.__APP_BASE_SHIM__;
});
