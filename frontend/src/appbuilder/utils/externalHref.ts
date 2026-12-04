import { isMaskedValue } from '../../privacy/maskedValue';

/**
 * External link for a displayed value from a template like 'tel:${value}' or 'mailto:${value}' ({{value}} still works when unbound).
 * Only tel:, mailto:, http: and https: are allowed, with the value sanitised or URL-encoded; anything else returns null.
 */
const PLACEHOLDER = /\$\{\s*value\s*\}|\{\{\s*value\s*\}\}/g;
const HAS_PLACEHOLDER = /\$\{\s*value\s*\}|\{\{\s*value\s*\}\}/;
const SAFE = /^(tel:\+?[0-9]{3,20}|mailto:[^\s]+|https?:\/\/[^\s/?#]+[^\s]*)$/i;

export function externalHref(template: string | undefined, raw: unknown): string | null {
  if (!template || !HAS_PLACEHOLDER.test(template) || raw === null || raw === undefined) return null;
  // A masked value (personal data masking) links nowhere: its digits are not the number.
  if (isMaskedValue(raw)) return null;
  const value = String(raw).trim();
  if (!value) return null;
  const pattern = template.trim();
  const href = /^tel:/i.test(pattern)
    ? 'tel:' + pattern.slice(4).replace(PLACEHOLDER, value).replace(/(?!^\+)[^0-9]/g, '')
    : pattern.replace(PLACEHOLDER, () => encodeURIComponent(value));
  return SAFE.test(href) ? href : null;
}
