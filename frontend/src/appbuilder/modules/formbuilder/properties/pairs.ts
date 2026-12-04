/** "a=b, c=d" <-> { a: "b", c: "d" } - the notation of the mapping fields (split at the first "="). */
export const pairsText = (map: Record<string, string> | undefined): string =>
  Object.entries(map || {}).map(([a, b]) => `${a}=${b}`).join(', ');

export const pairsFromText = (text: string): Record<string, string> =>
  Object.fromEntries(text.split(',').filter(s => s.trim()).map(pair => {
    const [a, ...b] = pair.split('=');
    return [a.trim(), b.join('=').trim()];
  }));
