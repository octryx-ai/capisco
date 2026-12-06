import { useCallback, useRef } from 'react';
import { useAuth } from '../../../context/AuthContext';

/** JSON calls below /api with the session headers; a refused call throws its error text. */
export function useMessagingApi() {
  const auth = useAuth();
  const authRef = useRef(auth);
  authRef.current = auth;
  return useCallback(async (path: string, init?: RequestInit) => {
    const response = await fetch(`${authRef.current.getBackendUrl()}/api${path}`, {
      ...init,
      headers: { ...authRef.current.getApiHeaders(), ...(init?.body ? { 'Content-Type': 'application/json' } : {}) }
    });
    if (response.status === 204) return null;
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.error || body?.message || `HTTP ${response.status}`);
    return body;
  }, []);
}
