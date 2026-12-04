import { getAuthHeaders, getBackendUrl } from '../../../utils/backend';

/**
 * The query library (templates for page queries), kept in the Studio: there is no standalone admin page, "From library" adopts a template, "Save to
 * library" writes one from a page query. Backend:
 * /api/appbuilder/query-library (table appbuilder_query_definition); reading for every user, writing ADMIN.
 */
export interface QueryTemplate {
  id: number;
  name: string;
  description?: string | null;
  datasetId?: number | string | null;
  sql?: string | null;
}

export type QueryTemplateInput = Omit<QueryTemplate, 'id'>;

const base = () => `${getBackendUrl()}/api/appbuilder/query-library`;

const failure = async (r: Response, fallback: string): Promise<Error> => {
  try {
    const body = await r.json();
    if (body && typeof body.error === 'string') return new Error(body.error);
  } catch {
    /* no JSON body */
  }
  return new Error(`${fallback} (HTTP ${r.status})`);
};

export const listTemplates = async (): Promise<QueryTemplate[]> => {
  const r = await fetch(base(), { headers: getAuthHeaders(), credentials: 'include' });
  if (!r.ok) throw await failure(r, 'Loading the query library failed');
  const data = await r.json();
  return Array.isArray(data) ? data : [];
};

export const createTemplate = async (input: QueryTemplateInput): Promise<QueryTemplate> => {
  const r = await fetch(base(), { method: 'POST', headers: getAuthHeaders(), credentials: 'include', body: JSON.stringify(input) });
  if (!r.ok) throw await failure(r, 'Saving the template failed');
  return r.json();
};

/** PUT replaces description, dataset and SQL as well - pass the whole template, not only what changed. */
export const updateTemplate = async (id: number, input: QueryTemplateInput): Promise<QueryTemplate> => {
  const r = await fetch(`${base()}/${id}`, { method: 'PUT', headers: getAuthHeaders(), credentials: 'include', body: JSON.stringify(input) });
  if (!r.ok) throw await failure(r, 'Saving the template failed');
  return r.json();
};

export const deleteTemplate = async (id: number): Promise<void> => {
  const r = await fetch(`${base()}/${id}`, { method: 'DELETE', headers: getAuthHeaders(), credentials: 'include' });
  if (!r.ok && r.status !== 404) throw await failure(r, 'Deleting the template failed');
};

/** The backend looks names up trimmed and exactly; the Studio asks before it overwrites one. */
export const findByName = (templates: QueryTemplate[], name: string): QueryTemplate | undefined => templates.find(t => t.name.trim() === name.trim());
