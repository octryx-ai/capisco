import { loadProviderCatalogue } from '../../../utils/providerCatalogue';
import { resolveProviderParams } from './queryStatement';
import type { PageQueryDef } from './pageQueryDef';

/**
 * Required provider parameters whose value resolves to nothing (an empty input, filter or page parameter). Such a
 * query is not sent: it waits for input instead of answering with an error. The catalogue is only asked when a
 * parameter is empty and the query does not note its required parameters itself.
 */
export const missingProviderInput = async (def: PageQueryDef, row?: Record<string, any> | null): Promise<string[]> => {
  const given = resolveProviderParams(def, row);
  const empty = Object.keys(def.params || {}).filter(name => !(name in given));
  if (empty.length === 0) return [];
  let required: string[];
  if (Array.isArray(def.requiredParams)) {
    required = def.requiredParams;
  } else {
    try {
      const provider = (await loadProviderCatalogue()).find(p => p.id === String(def.providerId || '').trim());
      required = provider ? provider.params.filter(p => p.required).map(p => p.name) : [];
    } catch {
      return [];
    }
  }
  return empty.filter(name => required.includes(name));
};
