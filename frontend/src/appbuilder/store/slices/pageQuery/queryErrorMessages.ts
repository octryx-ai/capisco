import { translate } from '../../../utils/translate';

/**
 * Extracts the readable message from a backend error body: plain text from /api/datasets/{id}/query, JSON elsewhere.
 * Returns null when nothing usable is in it.
 */
export const extractErrorDetail = (body: string): string | null => {
  const raw = String(body || '').trim();
  if (!raw) return null;

  let detail = raw;
  if (raw.startsWith('{') || raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      detail = String(parsed?.error || parsed?.message || parsed?.detail || parsed?.exception || '').trim();
    } catch {
      // not JSON - use the text unchanged
    }
  }

  // Strip the backend's technical prefix, it only duplicates "failed"
  detail = detail.replace(/^query execution failed:\s*/i, '').trim();
  if (!detail || /^<!doctype|^<html/i.test(detail)) return null;

  const collapsed = detail.replace(/\s+/g, ' ');
  return collapsed.length > 400 ? `${collapsed.slice(0, 400)}…` : collapsed;
};

/** An understandable error message instead of a bare HTTP code. */
export const formatQueryError = (name: string, status: number, body: string, provider = false, chart = false): string => {
  const prefix = translate('pageQuery.failed', 'Query "{{name}}" failed', { name });
  const detail = extractErrorDetail(body);

  // Admission failures are not provider diagnostics: never show tenant identities or server internals in a read-only widget.
  if (status === 401 || status === 403) {
    return `${prefix}: ${translate('pageQuery.forbidden', 'no permission for this data source.')}`;
  }

  // A provider answers with {error: key, message: readable}, which explains unavailable sources better than a generic code.
  if (provider) {
    let message: string | null = null;
    // Keys like pageProvider.k8s.forbidden have a translated sentence; prefer it to the server text.
    const keyed = (value: unknown): string | null => {
      if (typeof value !== 'string' || !value.startsWith('pageProvider.')) return null;
      const text = translate(`pageProvider.${value.slice('pageProvider.'.length)}`, '');
      return text && text !== value ? text : null;
    };
    try {
      const parsed = JSON.parse(String(body || ''));
      message = keyed(parsed?.error) ?? keyed(parsed?.message) ?? (typeof parsed?.message === 'string' && parsed.message.trim() ? parsed.message.trim() : null);
    } catch {
      message = null;
    }
    if (message) return `${prefix}: ${message}`;
    if (status === 404) return `${prefix}: ${translate('pageQuery.providerMissing', 'data provider not found.')}`;
  }
  if (status === 404 && chart && detail) return `${prefix}: ${detail}`;
  if (status === 404) {
    return `${prefix}: ${translate('pageQuery.datasetMissing', 'dataset not found.')}`;
  }
  return detail ? `${prefix}: ${detail}` : `${prefix} (HTTP ${status}).`;
};
