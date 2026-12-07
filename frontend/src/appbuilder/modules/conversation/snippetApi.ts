import { useCallback, useMemo } from 'react';
import { useAuth } from '../../../context/AuthContext';

export interface Snippet {
  id: number;
  name: string;
  language: string | null;
  body: string;
  prompts: string[];
  personal: boolean;
  version: number;
}

export interface SnippetDraft {
  name: string;
  language: string;
  body: string;
  prompts: string[];
  personal: boolean;
}

/** The page the widget runs on, so readers through a page get that page's workspace snippets. */
const pageParam = () => {
  const id = Number((window as unknown as { appBuilderPageId?: unknown }).appBuilderPageId);
  return Number.isFinite(id) && id > 0 ? `pageId=${id}` : '';
};

/** REST calls for the snippets of a conversation's workspace; errors carry the server's sentence. */
export function useSnippetApi() {
  const { getBackendUrl, getApiHeaders } = (useAuth() as any) || {};
  const call = useCallback(async (path: string, init: RequestInit = {}) => {
    const base = typeof getBackendUrl === 'function' ? getBackendUrl() : '';
    const headers = { 'Content-Type': 'application/json', ...(typeof getApiHeaders === 'function' ? getApiHeaders() : {}) };
    const sep = path.includes('?') ? '&' : '?';
    const page = pageParam();
    const resp = await fetch(`${base}/api/conversation-snippets${path}${page ? sep + page : ''}`, { ...init, headers, credentials: 'include' });
    if (resp.status === 204) return null;
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(body?.error || `HTTP ${resp.status}`);
    return body;
  }, [getBackendUrl, getApiHeaders]);

  return useMemo(() => ({
    list: (conversation: string): Promise<Snippet[]> => call(`?conversation=${encodeURIComponent(conversation)}`),
    render: (id: number, conversation: string, prompts: Record<string, string>): Promise<{ text: string }> =>
      call(`/${id}/render`, { method: 'POST', body: JSON.stringify({ conversation, prompts }) }),
    create: (conversation: string, draft: SnippetDraft): Promise<Snippet> =>
      call('', { method: 'POST', body: JSON.stringify({ conversation, ...draft }) }),
    update: (id: number, draft: SnippetDraft): Promise<Snippet> =>
      call(`/${id}`, { method: 'PUT', body: JSON.stringify(draft) }),
    remove: (id: number) => call(`/${id}`, { method: 'DELETE' })
  }), [call]);
}
