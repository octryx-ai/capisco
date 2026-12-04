import axios from 'axios';

/** Client of /api/privacy: page-check hints, per-field decisions, policies. */
export const MASK_TYPES = ['PHONE', 'EMAIL', 'PAN', 'ACCOUNT', 'NAME', 'IP', 'ADDRESS', 'PARTIAL', 'FULL'] as const;
export type MaskType = (typeof MASK_TYPES)[number];

export type PrivacyHint = {
  rule: string;
  key: string;
  column: string;
  statement?: string;
  maskType?: string;
  suggestion?: string;
  message: string;
  textKey: string;
  values: Record<string, unknown>;
};
export type FieldDecision = {
  id: number;
  dataSourceId: number;
  tableName: string;
  columnName: string;
  masked: boolean;
  maskType: MaskType | null;
  note?: string;
  decidedBy?: string;
  decidedAt?: string;
};
export type ReviewRow = { column: string; decision: FieldDecision | null; suggestion?: { type: MaskType; label: string; rule: string } };
export type Policy = {
  id?: number;
  scope: 'ALL' | 'ROLE' | 'GROUP' | 'TENANT';
  scopeValue: string;
  mode: 'MANDATORY' | 'DEFAULT_ON';
  note?: string;
  changedBy?: string;
  changedAt?: string;
};

const base = () => `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081'}`;
const headers = () => {
  const token = localStorage.getItem('auth_token') || '';
  return { headers: { Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}`, 'Content-Type': 'application/json' } };
};

export const checkPagePrivacy = (pageId: string | number, layout: unknown): Promise<PrivacyHint[]> =>
  axios.post(`${base()}/api/privacy/pages/${pageId}/check`, JSON.stringify(layout ?? {}), headers()).then(r => (Array.isArray(r.data) ? r.data : []));

export const listDataSources = (): Promise<Array<{ id: number; name: string }>> =>
  axios.get(`${base()}/api/datasources`, headers()).then(r => (Array.isArray(r.data) ? r.data : []));

export const listTables = (dataSourceId: number): Promise<string[]> =>
  axios
    .post(`${base()}/api/database-metadata/datasources/${dataSourceId}/tables`, {}, headers())
    .then(r => (Array.isArray(r.data) ? [...new Set<string>(r.data.map((x: any) => x.name).filter(Boolean))].sort() : []));

export const listColumns = (dataSourceId: number, table: string): Promise<string[]> =>
  axios
    .post(`${base()}/api/database-metadata/datasources/${dataSourceId}/tables/${encodeURIComponent(table)}/columns`, {}, headers())
    .then(r => (Array.isArray(r.data) ? r.data.map((c: any) => c.name).filter(Boolean) : []));

export const reviewColumns = (dataSourceId: number, table: string, columns: string[]): Promise<ReviewRow[]> =>
  axios.post(`${base()}/api/privacy/fields/review`, { dataSourceId, table, columns }, headers()).then(r => (Array.isArray(r.data) ? r.data : []));

export const listDecisions = (dataSourceId: number): Promise<FieldDecision[]> =>
  axios.get(`${base()}/api/privacy/fields?dataSourceId=${dataSourceId}`, headers()).then(r => (Array.isArray(r.data) ? r.data : []));

export const decide = (d: { dataSourceId: number; table: string; column: string; masked: boolean; maskType?: string | null; note?: string }) =>
  axios.put(`${base()}/api/privacy/fields`, d, headers()).then(r => r.data as FieldDecision);

export const undecide = (id: number) => axios.delete(`${base()}/api/privacy/fields/${id}`, headers());

export const listPolicies = (): Promise<Policy[]> => axios.get(`${base()}/api/privacy/policies`, headers()).then(r => (Array.isArray(r.data) ? r.data : []));

export const savePolicy = (p: Policy) => axios.put(`${base()}/api/privacy/policies`, p, headers()).then(r => r.data as Policy);

export const deletePolicy = (id: number) => axios.delete(`${base()}/api/privacy/policies/${id}`, headers());
