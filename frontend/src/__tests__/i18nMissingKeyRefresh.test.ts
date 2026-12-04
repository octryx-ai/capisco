import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * A page text published while a tab is open must not stay a raw key until the user reloads (otherwise a
 * page shows raw "section.ws.…" keys). A key without a default makes the tab fetch its bundle again - once a
 * minute at most, and never again for a key that is still missing after a fresh fetch.
 */
const fetchTranslations = vi.fn();
vi.mock('../services/TranslationService', () => ({
  default: { fetchTranslations, confirmedSessionToken: null, isProtectedNamespace: () => false, getNamespaceMapping: (n: string) => n }
}));

describe('missing key refresh', () => {
  afterEach(() => {
    vi.useRealTimers();
    fetchTranslations.mockReset();
  });

  it('fetches again for an unknown key and shows the new text; a really missing key causes no polling', async () => {
    vi.useFakeTimers();
    const { default: i18n, confirmTranslationSession, clearTranslationSession } = await import('../i18n');
    // Signed out a missing key asks nothing: texts exist only for a confirmed session.
    i18n.t('page.signed.out.key');
    await vi.advanceTimersByTimeAsync(61_000);
    expect(fetchTranslations).not.toHaveBeenCalled();

    fetchTranslations.mockResolvedValue({ core: { 'core.key': 'Core' }, translation: { 'known.key': 'Known' } });
    await confirmTranslationSession('Bearer fixture');
    await vi.advanceTimersByTimeAsync(61_000);

    fetchTranslations.mockResolvedValue({ core: { 'core.key': 'Core' }, translation: { 'known.key': 'Known', 'page.published.later': 'Published later' } });
    expect(i18n.t('page.published.later')).toBe('page.published.later');
    i18n.t('page.never.translated');
    await vi.advanceTimersByTimeAsync(61_000);
    expect(i18n.t('page.published.later')).toBe('Published later');

    const calls = fetchTranslations.mock.calls.length;
    i18n.t('page.never.translated');
    await vi.advanceTimersByTimeAsync(180_000);
    expect(fetchTranslations.mock.calls.length).toBe(calls);
    clearTranslationSession();
  });
});
