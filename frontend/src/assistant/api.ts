import { getAuthHeaders, getBackendUrl } from '../appbuilder/utils/backend';
export async function assistantApi(path: string, method = 'GET', body?: unknown, signal?: AbortSignal) {
  const response = await fetch(`${getBackendUrl()}/api/assistant${path}`, {
    method,
    headers: getAuthHeaders(),
    credentials: 'include',
    signal,
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  if (!response.ok) {
    let key = 'assistant.failed';
    try {
      const data = await response.json();
      key = data.messageKey || (String(data.detail || '').startsWith('assistant.') ? data.detail : key);
    } catch {}
    if (response.status === 409) key = path.startsWith('/admin/') ? 'assistant.policyConflict' : 'assistant.revisionConflict';
    if (response.status === 429) key = 'assistant.busy';
    if (response.status === 404) key = 'assistant.notFound';
    if (response.status === 403) key = key === 'assistant.failed' ? 'assistant.scopeChanged' : key;
    throw new Error(key);
  }
  return response.status === 204 ? null : response.json();
}
