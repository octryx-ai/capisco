import { getAuthHeaders, getBackendUrl } from '../../appbuilder/utils/backend';

/**
 * The report screens' HTTP: the platform's sign-in headers, or - in the print route's render mode - the render
 * session header instead (X-Capisco-Render, never Authorization).
 */

let renderToken: string | null = null;

export const setRenderToken = (token: string | null): void => { renderToken = token; };
export const getRenderToken = (): string | null => renderToken;

export const RENDER_HEADER = 'X-Capisco-Render';

export const apiHeaders = (json = true): Record<string, string> => {
  if (renderToken) {
    const headers: Record<string, string> = { [RENDER_HEADER]: renderToken };
    if (json) headers['Content-Type'] = 'application/json';
    return headers;
  }
  return getAuthHeaders(json);
};

export const apiUrl = (path: string): string => `${getBackendUrl()}${path}`;

/** A server error as { status, code, message, problems } - the shape the reports API answers with. */
export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string, public readonly body: any = null) {
    super(message);
    this.name = 'ApiError';
  }
}

const readError = async (response: Response): Promise<ApiError> => {
  let body: any = null;
  try { body = await response.json(); } catch { /* not JSON */ }
  const code = typeof body?.error === 'string' ? body.error : `http.${response.status}`;
  const message = typeof body?.message === 'string' && body.message ? body.message : `HTTP ${response.status}`;
  return new ApiError(response.status, code, message, body);
};

export const requestJson = async <T>(method: string, path: string, body?: unknown, extraHeaders: Record<string, string> = {}): Promise<T> => {
  const response = await fetch(apiUrl(path), {
    method,
    headers: { ...apiHeaders(body !== undefined), ...extraHeaders },
    credentials: 'include',
    ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {})
  });
  if (!response.ok) throw await readError(response);
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
};

export const requestBlob = async (method: string, path: string, body?: unknown): Promise<{ blob: Blob; headers: Headers }> => {
  const response = await fetch(apiUrl(path), {
    method,
    headers: apiHeaders(body !== undefined),
    credentials: 'include',
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  if (!response.ok) throw await readError(response);
  return { blob: await response.blob(), headers: response.headers };
};

export const uploadFile = async <T>(path: string, file: File): Promise<T> => {
  const form = new FormData();
  form.append('file', file);
  // no Content-Type: the browser sets the multipart boundary
  const response = await fetch(apiUrl(path), { method: 'POST', headers: apiHeaders(false), credentials: 'include', body: form });
  if (!response.ok) throw await readError(response);
  return response.json() as Promise<T>;
};
