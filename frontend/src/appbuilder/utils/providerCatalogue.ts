import { getBackendUrl, getAuthHeaders } from './backend';

/** The data provider catalogue (GET /api/page-providers): columns and declared parameters of each provider. */
export interface ProviderColumn {
  name: string;
  type: string;
  label?: string;
}
export interface ProviderParam {
  name: string;
  type: string;
  required?: boolean;
  label?: string;
  options?: string[] | null;
}
export interface ProviderDescriptor {
  id: string;
  label: string;
  description?: string;
  available: boolean;
  unavailableReason?: string | null;
  columns: ProviderColumn[];
  params: ProviderParam[];
  minRefreshMs?: number;
}

let catalogue: Promise<ProviderDescriptor[]> | null = null;
/** One catalogue request per session; a failed request is retried next time. */
export const loadProviderCatalogue = (): Promise<ProviderDescriptor[]> => {
  if (!catalogue) {
    catalogue = fetch(`${getBackendUrl()}/api/page-providers`, { headers: getAuthHeaders(), credentials: 'include' })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(d => (Array.isArray(d) ? (d as ProviderDescriptor[]) : []))
      .catch(error => {
        catalogue = null;
        throw error;
      });
  }
  return catalogue;
};
export const resetProviderCatalogue = () => {
  catalogue = null;
};
