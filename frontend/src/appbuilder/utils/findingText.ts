import type { TFunction } from 'i18next';

/**
 * The text of a page-check finding, whose translation key (pageCheck.static.*) is only known at run time.
 * The one place such a key reaches t(), so the i18n seed check sees a single pass-through call.
 */
export const findingText = (
  t: TFunction | ((key: string, options?: Record<string, unknown>) => string),
  finding: { text: string; values?: Record<string, unknown> },
  fallback: string
): string => (t as (key: string, options?: Record<string, unknown>) => string)(finding.text, { defaultValue: fallback, ...(finding.values || {}) });
