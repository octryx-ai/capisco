import { getAuthHeaders, getBackendUrl } from './backend';
import { resolveAll } from './textResolve';
import { translate } from './translate';

/**
 * Server-side page actions: a button names an action
 * (properties.serverAction) and its parameters; the server checks that the published
 * page declares it, validates the parameters and enforces the action's own rights.
 */
export class PageActionError extends Error {
  constructor(
    public key: string,
    message: string,
    public status: number
  ) {
    super(message);
  }
}

/**
 * Parameter templates -> values: each string value of the JSON template is resolved at click time AFTER parsing, so typed
 * quotes cannot change the request. autoKey adds a fresh idempotencyKey unless the template sets one.
 */
export const resolveActionParams = (template: unknown, row?: Record<string, any> | null, autoKey = false): Record<string, string> => {
  let parsed: unknown = template;
  if (typeof template === 'string') {
    const text = template.trim();
    parsed = text ? JSON.parse(text) : {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new PageActionError('pageAction.invalidParams', 'Parameters must be a JSON object', 400);
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (value === null || value === undefined) continue;
    const text = typeof value === 'string' ? resolveAll(value, row ?? null) : typeof value === 'object' ? JSON.stringify(value) : String(value);
    if (text !== '') out[key] = text;
  }
  if (autoKey && !out.idempotencyKey) {
    out.idempotencyKey =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(36).slice(2, 10)}`;
  }
  return out;
};

export const executePageAction = async (actionId: string, params: Record<string, string>): Promise<Record<string, any>> => {
  if (!/^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*)+$/.test(actionId)) throw new PageActionError('pageAction.unknown', 'Invalid action', 400);
  const pageId = (window as any).appBuilderPageId;
  const response = await fetch(`${getBackendUrl()}/api/page-actions/${actionId}/execute`, {
    method: 'POST',
    headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
    body: JSON.stringify({ pageId, params })
  });
  const text = await response.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!response.ok) {
    const key = typeof body?.error === 'string' ? body.error : 'pageAction.failed';
    // Only the action families' own keys are translated (prefix kept visible for the i18n check).
    const translated = key.startsWith('pageAction.') ? translate(`pageAction.${key.slice('pageAction.'.length)}`, '') : '';
    throw new PageActionError(
      key,
      translated && translated !== key ? translated : translate('pageAction.failedGeneric', 'The action could not be carried out ({{key}}).', { key }),
      response.status
    );
  }
  return body && typeof body === 'object' ? body : {};
};
