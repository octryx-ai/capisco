import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cachedGet, clearApiCache, forgetAfterWrite } from '../apiCache';

const ok = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);

beforeEach(() => {
  clearApiCache();
  vi.restoreAllMocks();
});

describe('apiCache', () => {
  it('answers a repeated request within the window from memory', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok([1]));
    expect(await cachedGet('/api/menu')).toEqual([1]);
    expect(await cachedGet('/api/menu')).toEqual([1]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('forgets everything after a successful write, not after a read', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok([1]));
    await cachedGet('/api/menu');
    forgetAfterWrite({ config: { method: 'get' } });
    await cachedGet('/api/menu');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    forgetAfterWrite({ config: { method: 'put' } });
    await cachedGet('/api/menu');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failed answer', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementationOnce(() => Promise.resolve({ ok: false, status: 500 } as Response))
      .mockImplementation(() => ok([2]));
    await expect(cachedGet('/api/menu')).rejects.toThrow('HTTP 500');
    expect(await cachedGet('/api/menu')).toEqual([2]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
