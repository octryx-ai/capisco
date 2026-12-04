import type { Environment, Finding } from './findingTypes';
import { asData, isObject } from './layoutTiles';

/**
 * Collects all `t:` keys of the layout, across the whole document including embedded JSON.
 * Only texts that BEGIN with `t:` count, otherwise every "font: 18px" would be a finding.
 */
const translationKeys = (layout: unknown): Map<string, string> => {
  const found = new Map<string, string>();
  const walk = (node: unknown, path: string): void => {
    if (typeof node === 'string') {
      if (node.startsWith('t:')) {
        const key = node.slice(2).trim();
        if (key && !found.has(key)) found.set(key, path);
      }
      // Embedded JSON holds keys too (rows, columnConfigs).
      const payload = asData(node);
      if (payload !== null && typeof payload === 'object') walk(payload, path);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((k, i) => walk(k, `${path}[${i}]`));
      return;
    }
    if (!isObject(node)) return;
    for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`);
  };
  walk(layout, 'layout');
  return found;
};

/** A `t:` key without a translation in an active language. */
export const ruleTranslations = (layout: unknown, environment: Environment, findings: Finding[]): void => {
  const languages = environment.languages;
  const existing = environment.translations;
  if (!languages || languages.length === 0 || !existing) return;

  const present = new Map<string, Set<string>>();
  for (const language of languages) {
    present.set(language.code, new Set(existing[language.code] ?? []));
  }

  for (const [key, path] of translationKeys(layout)) {
    const missing = languages.filter(s => !(present.get(s.code)?.has(key)));
    if (missing.length === 0) continue;
    // Missing in the default language means EVERYBODY sees the bare key (error); otherwise only that language's users (hint).
    const inDefaults = missing.some(s => s.isDefault);
    findings.push({
      rule: 'translationMissing',
      severity: inDefaults ? 'error' : 'hint',
      key: `translation:${path}:${key}`,
      text: 'pageCheck.static.translationMissing',
      values: {
        key,
        languages: missing.map(s => s.name ?? s.code).join(', ')
      }
    });
  }
};
