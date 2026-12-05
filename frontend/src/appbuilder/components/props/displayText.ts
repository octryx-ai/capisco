import i18next from 'i18next';
import { resolveI18n } from '../../utils/textResolve';
import type { TFunc } from '../../../utils/translateFunction';

/**
 * What a stored text reads like on the page: "t:<key>" resolved the way the
 * viewer resolves it (utils/textResolve), anything else unchanged. For headers
 * and section summaries - a raw key there tells nobody what the widget is.
 */
export const displayText = (value: unknown, t: TFunc): string =>
  typeof value === 'string' ? resolveI18n(value.trim(), t) : '';

/** English (the source) first, then every other language i18next holds a bundle for. */
const languagesIn = (store: BundleStore): string[] =>
  Object.keys(store)
    .filter(lng => lng !== 'cimode' && lng !== 'dev')
    .sort((a, b) => (a === 'en' ? -1 : b === 'en' ? 1 : a.localeCompare(b)));

/** i18next's store: language -> namespace -> keys (flat "a.b" keys, as the database delivers them). */
type BundleStore = Record<string, Record<string, unknown> | undefined>;

/** A loaded bundle: at least one namespace of that language holds a key. */
const isLoaded = (namespaces: Record<string, unknown> | undefined): boolean =>
  !!namespaces && Object.values(namespaces).some(bundle => !!bundle && typeof bundle === 'object' && Object.keys(bundle).length > 0);

/** The text of a key in ONE bundle - flat key first, then the nested path; never another language. */
const textIn = (bundle: unknown, key: string): string => {
  if (!bundle || typeof bundle !== 'object') return '';
  const flat = (bundle as Record<string, unknown>)[key];
  if (typeof flat === 'string') return flat;
  let node: unknown = bundle;
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object') return '';
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : '';
};

export type KeyTranslation = { lng: string; text: string } | { lng: string; missing: true };

/**
 * What each language's own bundle holds for a key: its text, or "missing" when
 * the bundle is loaded but lacks the key. Languages whose bundle is not loaded
 * are left out - i18next would answer for them with the fallback language,
 * which is exactly what must not be shown as that language's text.
 */
export function bundleTranslations(store: BundleStore, key: string): KeyTranslation[] {
  const result: KeyTranslation[] = [];
  languagesIn(store).forEach(lng => {
    const namespaces = store[lng];
    if (!isLoaded(namespaces)) return;
    const text = Object.values(namespaces!).map(bundle => textIn(bundle, key)).find(Boolean);
    result.push(text ? { lng, text } : { lng, missing: true });
  });
  return result;
}

const keyOf = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().startsWith('t:') ? value.trim().slice(2).trim() : null;

const loadedStore = (): BundleStore => {
  try {
    return ((i18next as any).store?.data || {}) as BundleStore;
  } catch {
    return {};
  }
};

/**
 * The translations of a "t:" text in the languages whose bundles are loaded,
 * e.g. [{ lng: 'en', text: 'Regions' }, { lng: 'fr', text: 'Régions' }].
 * Empty for plain text; a loaded language without the key is not listed.
 */
export function translationsOf(value: unknown, store: BundleStore = loadedStore()): Array<{ lng: string; text: string }> {
  const key = keyOf(value);
  if (!key) return [];
  return bundleTranslations(store, key).filter((entry): entry is { lng: string; text: string } => 'text' in entry);
}

/**
 * The hint under a "t:" text field: its key and its text in each loaded language, or "no translation yet" where a
 * loaded bundle lacks it. Languages without a loaded bundle are omitted; plain text gives an empty string.
 */
export function translationHint(value: unknown, t: TFunc, store: BundleStore = loadedStore()): string {
  const key = keyOf(value);
  if (key === null) return '';
  const parts = [t('props.panel.translationKey', { defaultValue: 'Key {{key}}', key: String(value).trim(), interpolation: { escapeValue: false } })];
  bundleTranslations(store, key).forEach(entry => parts.push(`${entry.lng.toUpperCase()}: ${'text' in entry
    ? entry.text
    : t('props.panel.translationMissing', { defaultValue: 'no translation yet' })}`));
  return parts.join(' · ');
}
