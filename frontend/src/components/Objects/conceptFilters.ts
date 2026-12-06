/** "taxonomy:code" filters as a map by taxonomy, and back. */
export const parseConcepts = (raw: string[]): Record<string, string> =>
  Object.fromEntries(raw.map(r => r.split(':')).filter(p => p.length >= 2 && p[0] && p[1]).map(([k, ...rest]) => [k, rest.join(':')]));

export const conceptParams = (selected: Record<string, string>): string[] =>
  Object.entries(selected).filter(([, code]) => code).map(([taxonomy, code]) => `${taxonomy}:${code}`);
