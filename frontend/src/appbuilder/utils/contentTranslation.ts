import { useEffect, useReducer } from 'react';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { getAuthHeaders, getBackendUrl } from './backend';

/**
 * Dynamic content without a translation key, translated by the server once per language and cached for the session;
 * the original shows until the translation arrives, and one render's requests are bundled.
 * Widgets enable it with "translateContent" (or per field "translate").
 */
const cache = new Map<string, string>();
const waiting = new Map<string, Set<string>>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

const keyOf = (language: string, text: string) => `${language}\u0000${text}`;

const flush = () => {
  timer = null;
  const batches = Array.from(waiting.entries());
  waiting.clear();
  for (const [language, set] of batches) {
    const texts = Array.from(set);
    for (let i = 0; i < texts.length; i += 50) void request(language, texts.slice(i, i + 50));
  }
};

const request = async (language: string, texts: string[]) => {
  try {
    const response = await fetch(`${getBackendUrl()}/api/i18n/content/translate`, {
      method: 'POST', credentials: 'include', headers: getAuthHeaders(), body: JSON.stringify({ texts, language })
    });
    const body = response.ok ? await response.json() : null;
    const out: Array<string | null> = Array.isArray(body?.translations) ? body.translations : [];
    texts.forEach((text, i) => cache.set(keyOf(language, text), out[i] || text));
  } catch {
    // Without a translation the original stays - content is never hidden because a translation failed.
    texts.forEach(text => cache.set(keyOf(language, text), text));
  }
  listeners.forEach(listener => listener());
};

const ask = (language: string, text: string) => {
  if (cache.has(keyOf(language, text))) return;
  cache.set(keyOf(language, text), text); // asked once; the original until the answer
  if (!waiting.has(language)) waiting.set(language, new Set());
  waiting.get(language)!.add(text);
  if (!timer) timer = setTimeout(flush, 60);
};

/** The texts in the viewer's language (or as they are while the translation is on its way / when disabled). */
export const useContentTranslation = (texts: Array<string | null | undefined>, enabled: boolean): Array<string | null | undefined> => {
  // useTranslation re-renders on a language change; the instance may be missing where the hook is stubbed (tests).
  const { i18n } = useTranslation() as { i18n?: typeof i18next };
  const language = String((i18n ?? i18next)?.language || 'en').split('-')[0].toLowerCase();
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const signature = enabled ? texts.map(t => t ?? '').join('\u0001') : '';
  useEffect(() => {
    if (!enabled) return undefined;
    listeners.add(rerender);
    texts.forEach(text => { if (text && /\p{L}/u.test(text)) ask(language, text); });
    return () => { listeners.delete(rerender); };
  }, [enabled, language, signature]);
  if (!enabled) return texts;
  return texts.map(text => (text ? cache.get(keyOf(language, text)) ?? text : text));
};
