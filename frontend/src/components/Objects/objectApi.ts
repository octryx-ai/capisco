import axios from 'axios';
import type { ExplorerLayout, Facet, ObjectView, RelatedObjects, SearchHit, TaxonomyInfo, TypeInfo } from './objectTypes';

/** Calls of the object runtime; the client sends a workspace, a type, an id, a relation or concepts, never SQL. */
export const objectApi = (backendUrl: string, headers: Record<string, string>) => {
  const base = `${backendUrl}/api/ontology/runtime`;
  const params = (workspace: string | null | undefined, extra: Record<string, unknown> = {}) => ({
    headers,
    params: { ...(workspace ? { workspace } : {}), ...extra },
    paramsSerializer: { indexes: null }
  });
  const object = (type: string, id: string) => `${base}/objects/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
  const layout = (type: string, id: string) => `${base}/explorer-layouts/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
  const filters = (q: string, type?: string, concepts: string[] = []) => ({
    ...(q ? { q } : {}), ...(type ? { type } : {}), ...(concepts.length ? { concept: concepts } : {})
  });
  return {
    types: async (workspace?: string | null): Promise<TypeInfo[]> => (await axios.get(`${base}/types`, params(workspace))).data,
    search: async (workspace: string | null | undefined, q: string, type?: string, concepts: string[] = []): Promise<SearchHit[]> =>
      (await axios.get(`${base}/search`, params(workspace, filters(q, type, concepts)))).data,
    facets: async (workspace: string | null | undefined, q: string, type?: string, concepts: string[] = []): Promise<Facet[]> =>
      (await axios.get(`${base}/facets`, params(workspace, filters(q, type, concepts)))).data,
    taxonomies: async (workspace?: string | null): Promise<TaxonomyInfo[]> => (await axios.get(`${base}/taxonomies`, params(workspace))).data,
    taxonomy: async (workspace: string | null | undefined, key: string): Promise<Facet> =>
      (await axios.get(`${base}/taxonomies/${encodeURIComponent(key)}`, params(workspace))).data,
    object: async (workspace: string | null | undefined, type: string, id: string): Promise<ObjectView> =>
      (await axios.get(object(type, id), params(workspace))).data,
    related: async (workspace: string | null | undefined, type: string, id: string, relation: string, direction: string, limit: number): Promise<RelatedObjects> =>
      (await axios.get(`${object(type, id)}/relations/${encodeURIComponent(relation)}`, params(workspace, { direction, limit }))).data,
    act: async (workspace: string | null | undefined, type: string, id: string, action: string): Promise<Record<string, unknown>> =>
      (await axios.post(`${object(type, id)}/actions/${encodeURIComponent(action)}`, {}, params(workspace))).data,
    layout: async (workspace: string | null | undefined, type: string, id: string): Promise<ExplorerLayout | null> =>
      (await axios.get(layout(type, id), params(workspace))).data || null,
    saveLayout: async (workspace: string | null | undefined, type: string, id: string, value: ExplorerLayout): Promise<void> => {
      await axios.put(layout(type, id), value, params(workspace));
    },
    forgetLayout: async (workspace: string | null | undefined, type: string, id: string): Promise<void> => {
      await axios.delete(layout(type, id), params(workspace));
    }
  };
};

export type ObjectApi = ReturnType<typeof objectApi>;
