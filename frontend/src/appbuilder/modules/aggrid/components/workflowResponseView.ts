/** What a workflow's response node answered, readable in the result dialog: one sentence and a few plain fields. */

const MESSAGE_KEYS = ['message', 'text', 'summary'];
const MAX_FIELDS = 8;

const isPlain = (value: unknown) => ['string', 'number', 'boolean'].includes(typeof value);

/** The response's sentence: the response itself when it is text, otherwise its message, text or summary field. */
export const responseMessage = (response: unknown): string => {
  if (typeof response === 'string') return response.trim();
  if (!response || typeof response !== 'object' || Array.isArray(response)) return '';
  for (const key of MESSAGE_KEYS) {
    const value = (response as Record<string, unknown>)[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
};

/** The response's other plain fields (no nested objects, no internal "_" keys), at most eight. */
export const responseFields = (response: unknown): Array<[string, string]> => {
  if (!response || typeof response !== 'object' || Array.isArray(response)) return [];
  const message = responseMessage(response);
  return Object.entries(response as Record<string, unknown>)
    .filter(([key, value]) => !key.startsWith('_') && isPlain(value) && !(MESSAGE_KEYS.includes(key) && value === message))
    .slice(0, MAX_FIELDS)
    .map(([key, value]) => [key, String(value)]);
};
