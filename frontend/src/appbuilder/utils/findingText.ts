import type { TFunc } from '../../utils/translateFunction';

/**
 * The text of a page-check finding, whose translation key (pageCheck.static.*) is only known at run time.
 * The one place such a key reaches t(), so the i18n seed check sees a single pass-through call.
 */
export const findingText = (
  t: TFunc,
  finding: { text: string; values?: Record<string, unknown> },
  fallback: string
): string => t(finding.text, { defaultValue: fallback, ...(finding.values || {}) });
