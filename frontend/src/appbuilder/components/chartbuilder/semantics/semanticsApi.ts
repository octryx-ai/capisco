import { getAuthHeaders, getBackendUrl } from '../../../utils/backend';
import { errorDetail } from '../../../chartquery/api';
import type { FieldType } from '../../../chartquery/types';

/**
 * Dataset semantics maintenance (ADMIN only, the server enforces it): field meaning and saved metrics of a dataset.
 * Contract: the chart semantics endpoints and the dataset metrics of the backend.
 */

/** One field as GET /api/datasets/{id}/semantics shows it (active fields only). */
export interface SemanticsField {
  name: string;
  label?: string | null;
  type: FieldType;
  personal: boolean;
  personalSource?: 'privacy' | 'dataset' | 'suggested' | null;
  /** mask type name, 'NONE' = decided not personal, null = nobody decided */
  decision?: string | null;
  suggestion?: string | null;
  format?: string | null;
  dataType?: string | null;
}

/** Every column of the dataset, also the inactive ones. */
export interface SemanticsColumn {
  name: string;
  label?: string | null;
  dataType?: string | null;
  type: FieldType;
  /** the field type was set by hand (otherwise read from the database type) */
  typeSet: boolean;
  format?: string | null;
  active: boolean;
  /** a plain name a chart can use */
  usable: boolean;
}

export interface SemanticsMetric {
  name: string;
  label?: string | null;
  expression?: string | null;
  format?: string | null;
  description?: string | null;
  valid: boolean;
  error?: string | null;
}

export interface DatasetSemantics {
  datasetId: number;
  name: string;
  defaultTimeColumn?: string | null;
  chartable: boolean;
  fields: SemanticsField[];
  metrics: SemanticsMetric[];
  columns?: SemanticsColumn[];
}

export interface PrivacyReview {
  dataSourceIds: number[];
  personal: Array<{ name: string; maskType: string }>;
  notPersonal: string[];
  undecided: Array<{ name: string; suggestion?: string | null }>;
  markedOnDataset: string[];
  decideAt: string;
  tables?: string[];
}

export interface MetricDraft {
  name: string;
  label?: string;
  expression: string;
  format?: string;
  description?: string;
}

export interface MetricCheck {
  valid: boolean;
  problems: Partial<Record<'name' | 'format' | 'expression', string>>;
  fields: string[];
  metrics: string[];
  personal: string[];
  breaks: Array<{ name: string; error: string }>;
  sample?: { value: unknown; timeColumn?: string | null; range?: string | null; from?: string | null; to?: string | null; executionTimeMs?: number } | null;
  sampleError?: string | null;
}

export interface FieldChange {
  name: string;
  label?: string;
  type?: string;
  format?: string;
  active?: boolean;
}

const url = (datasetId: string | number, path = '') =>
  `${getBackendUrl()}/api/datasets/${encodeURIComponent(String(datasetId))}/semantics${path}`;

const call = async <T>(input: string, method: string, body?: unknown, signal?: AbortSignal): Promise<T> => {
  const resp = await fetch(input, {
    method,
    headers: body === undefined ? getAuthHeaders(false) : { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
    signal
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    const error = new Error(errorDetail(text) || `HTTP ${resp.status}`) as Error & { status?: number };
    error.status = resp.status;
    throw error;
  }
  return resp.json() as Promise<T>;
};

export const loadSemantics = (datasetId: string | number, signal?: AbortSignal) => call<DatasetSemantics>(url(datasetId), 'GET', undefined, signal);

export const saveSemantics = (datasetId: string | number, update: { defaultTimeColumn?: string; fields?: FieldChange[]; metrics?: MetricDraft[] }) =>
  call<DatasetSemantics>(url(datasetId), 'PUT', update);

export const discoverFields = (datasetId: string | number) =>
  call<{ added: string[]; privacy: PrivacyReview }>(url(datasetId, '/discover'), 'POST', {});

export const loadPrivacy = (datasetId: string | number, signal?: AbortSignal) =>
  call<PrivacyReview>(url(datasetId, '/privacy'), 'GET', undefined, signal);

export const checkMetric = (datasetId: string | number, draft: MetricDraft, sample?: { range?: string; timeZone?: string }, signal?: AbortSignal) =>
  call<MetricCheck>(url(datasetId, '/metrics/validate'), 'POST', { ...draft, sample: !!sample, range: sample?.range, timeZone: sample?.timeZone }, signal);

export const deleteMetric = (datasetId: string | number, name: string) =>
  call<{ deleted: string }>(url(datasetId, `/metrics/${encodeURIComponent(name)}`), 'DELETE');

/** The privacy page (system/personal-data), preselected on the dataset's source and table. */
export const privacyPageHref = (review: PrivacyReview | null | undefined): string => {
  const params = new URLSearchParams();
  if (review?.dataSourceIds?.length) params.set('dataSource', String(review.dataSourceIds[0]));
  if (review?.tables?.length) params.set('table', review.tables[0]);
  const query = params.toString();
  return `/system/personal-data${query ? `?${query}` : ''}`;
};

/** One chart query of a published page that names a metric (GET …/metrics/{name}/usage). */
export interface MetricUsageEntry {
  pageId: number;
  pageName?: string | null;
  slug?: string | null;
  query: string;
}

export const loadMetricUsage = (datasetId: string | number, name: string, signal?: AbortSignal) =>
  call<{ datasetId: number; metric: string; scanned: boolean; usages: MetricUsageEntry[] }>(
    url(datasetId, `/metrics/${encodeURIComponent(name)}/usage`), 'GET', undefined, signal);
