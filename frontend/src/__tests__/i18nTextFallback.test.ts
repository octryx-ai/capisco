import { describe, expect, it, vi } from 'vitest';

/**
 * How the app's i18next setup picks a text once a second language is loaded: a text saved empty stays empty, a key
 * the language lacks shows in English, and plural forms come from the chosen language.
 */
const bundles: Record<string, Record<string, Record<string, string>>> = {
  en: {
    core: { 'core.key': 'Core' },
    translation: { 'shown.empty': 'Only English has this text', 'only.english': 'English text', 'order_one': '{{count}} order', 'order_other': '{{count}} orders' }
  },
  fr: {
    core: { 'core.key': 'Noyau' },
    translation: { 'shown.empty': '', 'order_one': '{{count}} commande', 'order_other': '{{count}} commandes' }
  }
};
const fetchTranslations = vi.fn(async (language: string) => bundles[language]);
vi.mock('../services/TranslationService', () => ({
  default: { fetchTranslations, confirmedSessionToken: null, isProtectedNamespace: () => false, getNamespaceMapping: (n: string) => n }
}));

describe('text fallback of the i18n setup', () => {
  it('keeps an empty French text empty, shows a missing one in English and uses French plurals', async () => {
    const { default: i18n, confirmTranslationSession, loadLanguageTranslations, clearTranslationSession } = await import('../i18n');
    await confirmTranslationSession('Bearer fixture');
    await i18n.changeLanguage('fr');
    await loadLanguageTranslations('fr');

    expect(i18n.t('shown.empty')).toBe('');
    expect(i18n.t('only.english')).toBe('English text');
    expect(i18n.t('order', { count: 1 })).toBe('1 commande');
    expect(i18n.t('order', { count: 3 })).toBe('3 commandes');
    clearTranslationSession();
  });
});
