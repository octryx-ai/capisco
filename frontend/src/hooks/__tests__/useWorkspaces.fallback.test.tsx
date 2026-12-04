import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const api = vi.hoisted(() => ({ cachedGet: vi.fn(), invalidate: vi.fn() }));
vi.mock('../../utils/apiCache', () => api);
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), hasRole: () => true, user: { username: 'u' } }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }));

import { useWorkspaces } from '../useWorkspaces';

const apps = [{ id: 1, name: 'Demo Module' }, { id: 5, name: 'Platform' }];

beforeEach(() => { api.cachedGet.mockReset(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });

describe('useWorkspaces fallback', () => {
  it('derives workspaces only when the endpoint does not exist (404)', async () => {
    api.cachedGet.mockImplementation((url: string) => url.endsWith('/api/workspaces/mine') ? Promise.reject(new Error('HTTP 404')) : Promise.resolve(apps));
    const { result } = renderHook(() => useWorkspaces());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.source).toBe('derived');
    expect(result.current.workspaces.map((w) => w.key)).toEqual(['applications', 'administration']);
  });

  it('shows no workspaces instead of a different structure when the server fails', async () => {
    api.cachedGet.mockImplementation((url: string) => url.endsWith('/api/workspaces/mine') ? Promise.reject(new Error('HTTP 500')) : Promise.resolve(apps));
    const { result } = renderHook(() => useWorkspaces());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.source).toBeNull();
    expect(result.current.workspaces).toEqual([]);
  });
});
