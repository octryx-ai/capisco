/**
 * Every key the code (platform and module bundles) asks for must have a row in the English seed. A key without a row
 * never reaches the translation list and stays English in every other language.
 */
import { describe, it, expect } from 'vitest';
import { seedTranslations, translationCorpus } from './support/i18nCorpus';

const corpus = translationCorpus();
const en = seedTranslations('en');

/**
 * Modules that owe English seed rows and how many; empty and meant to stay so. A pinned number (rather than an
 * exclusion) still fails when somebody adds an untranslated key, so such a line may only go down.
 */
const KNOWN_GAPS: Record<string, number> = {};

const moduleOf = (where: string): string | null => {
  const match = /modules[\\/]([^\\/]+)[\\/]/.exec(where);
  return match ? match[1] : null;
};

/** Missing rows that are not on the pinned debt list, grouped per module. */
const unexpected = (missing: { key: string; where: string }[]) => {
  const perModule = new Map<string, Set<string>>();
  const rest: { key: string; where: string }[] = [];
  missing.forEach(call => {
    const owner = moduleOf(call.where);
    if (owner && owner in KNOWN_GAPS) {
      if (!perModule.has(owner)) perModule.set(owner, new Set());
      perModule.get(owner)!.add(call.key);
    } else {
      rest.push(call);
    }
  });
  const grown = [...perModule.entries()]
    .filter(([owner, keys]) => keys.size > KNOWN_GAPS[owner])
    .map(([owner, keys]) => ({
      key: `${owner}: ${keys.size} untranslated keys, pinned at ${KNOWN_GAPS[owner]}`,
      where: 'translate them rather than raising the number',
    }));
  return [...rest, ...grown];
};

/** file:line list for the failure message - a bare key says nothing. */
const listing = (entries: { key: string; where: string }[]): string =>
  [...new Map(entries.map(e => [`${e.key} ${e.where}`, e])).values()]
    .map(e => `  ${e.key}  (${e.where})`).join('\n');

describe('i18n seed covers every key the frontend uses', () => {
  /**
   * A scan that finds nothing passes every check below. This guard makes a
   * broken walk or a moved source root fail loudly instead of quietly.
   */
  it('has actually read the sources and the seed', () => {
    expect(corpus.files).toBeGreaterThan(300);
    expect(new Set(corpus.literal.map(c => c.key)).size).toBeGreaterThan(2000);
    expect(Object.keys(en).length).toBeGreaterThan(2000);
  });

  it('has an English row for every key used in the code', () => {
    const missing = unexpected(corpus.literal.filter(call => !(call.key in en)));
    expect(missing.length, `keys without an English seed row:\n${listing(missing)}`).toBe(0);
  });


  /**
   * A pinned debt must be real: an entry whose gap is closed fails here until it is removed. With the map empty this
   * test asserts nothing.
   */
  it('the pinned gaps still exist, so the numbers mean something', () => {
    Object.keys(KNOWN_GAPS).forEach(owner => {
      const keys = new Set(corpus.literal
        .filter(call => moduleOf(call.where) === owner && !(call.key in en))
        .map(call => call.key));
      expect(keys.size,
        `${owner} has no untranslated keys left - remove it from KNOWN_GAPS`).toBeGreaterThan(0);
    });
  });

  /**
   * Keys assembled at run time: with a fixed beginning (`palette.type.`) the family must exist in the seed; a plain
   * variable key cannot be checked statically. The latter are listed by the test below so they stay visible.
   */
  it('resolves every run-time key family in the English seed', () => {
    const withPrefix = corpus.runtime.filter(call => call.prefix);
    expect(withPrefix.length).toBeGreaterThan(0);

    const unresolved = withPrefix.filter(call => {
      // A call that carries its own English default still shows something
      // readable; only a call with neither a seed family nor a default puts
      // the raw key in front of the user.
      if (call.hasDefault) return false;
      return !Object.keys(en).some(key => key.startsWith(call.prefix as string));
    });

    expect(
      unresolved.length,
      'run-time keys with neither a seed family nor an English default:\n' +
      unresolved.map(c => `  ${c.expression}  (${c.where})`).join('\n')
    ).toBe(0);
  });

  /**
   * The pass-through calls (a helper translating a key it was handed) are counted, not resolved. If the number grows, a
   * new place passes keys to i18next past every static check and deserves a look.
   */
  it('keeps the untraceable keys to the known handful of helpers', () => {
    const passThrough = corpus.runtime.filter(call => !call.prefix);
    expect(
      passThrough.length,
      'keys that no static check can follow:\n' +
      passThrough.map(c => `  ${c.expression}  (${c.where})`).join('\n')
      // 20 in the platform plus one shim helper per module bundle; +1 for page texts looked up by their place key in
      // AppBuilderViewer (registered at save time, database only). +1 for ${t:key} in page queries (textResolve), where
      // the key lives in the page's SQL.
    ).toBeLessThanOrEqual(56);
  });
});
