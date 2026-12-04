import { getBackendUrl, getAuthHeaders } from './backend';
import { getPageParams, resolveAllSql, substituteVarsSql, sqlPlaceholderValue, braceValue, currentLanguage } from './textResolve';

/**
 * Registered statements: in the viewer, tiles send a template marker plus values and the server runs the published SQL
 * (POST /api/appbuilder/v2/pages/{id}/run); the editor still uses free SQL. sqlFor(), datasetFetch() and dataSourceFetch() replace the SQL builders and
 * fetch calls.
 */

const MARK = '/*capisco-registered:';
const END = '*/';

/** The viewer runs registered statements; the editor (and pages outside the App Builder) free SQL. */
export const registeredMode = (): boolean => {
  const w = window as any;
  return w.appBuilderRegistered === true && Number.isFinite(Number(w.appBuilderPageId));
};

/** Placeholder name -> value, as the server needs them for the template. */
export const sqlValues = (
  template: string,
  data?: Record<string, any> | null,
  withBraces = false,
  params?: Record<string, string>
): Record<string, unknown> => {
  const pageParams = params || getPageParams();
  const values: Record<string, unknown> = {};
  if (withBraces) {
    for (const match of template.matchAll(/\{\{([^}]+)\}\}/g)) {
      const expression = match[1].trim();
      values['{{' + expression + '}}'] = braceValue(expression);
    }
  }
  for (const match of template.matchAll(/\$\{([^}]+)\}/g)) {
    const name = match[1].trim();
    const { value, present } = sqlPlaceholderValue(name, data, pageParams);
    if (value !== undefined) values[name] = typeof value === 'object' && value !== null ? JSON.stringify(value) : value;
    else if (present) values[name] = null;
  }
  // The server fills ${t:key} itself, in the language it is told: send it also when the statement does not name
  // ${user.language} - without it the texts came in English on a French screen.
  if (values['user.language'] === undefined && /\$\{\s*t:/.test(template)) values['user.language'] = currentLanguage();
  return values;
};

const encode = (text: string): string => btoa(unescape(encodeURIComponent(text)));
const decode = (text: string): string => decodeURIComponent(escape(atob(text)));

/**
 * The statement a tile sends: filled SQL in the editor, the marker in the viewer.
 * @param withBraces the template may contain {{...}} bindings (resolveAllSql) - false: only ${...} (substituteVarsSql)
 */
export const sqlFor = (template: string | undefined | null, data?: Record<string, any> | null, withBraces = true, params?: Record<string, string>): string => {
  if (!template) return '';
  if (!registeredMode()) {
    return withBraces ? resolveAllSql(template, data, params) : substituteVarsSql(template, data, params);
  }
  return MARK + encode(JSON.stringify({ t: template, v: sqlValues(template, data, withBraces, params) })) + END;
};

/** sqlFor for templates with ${...} only (where a tile used substituteVarsSql). */
export const sqlForVars = (template: string | undefined | null, data?: Record<string, any> | null, params?: Record<string, string>): string =>
  sqlFor(template, data, false, params);

/** The marker for a template whose values the tile already holds (DynamicTabs: {tabParam}). */
export const sqlWithValues = (template: string, values: Record<string, unknown>, fallback: () => string): string =>
  registeredMode() ? MARK + encode(JSON.stringify({ t: template, v: values })) + END : fallback();

const DATASET_QUERY = /\/api\/datasets\/(\d+)\/query$/;

/** The run request for the marker in `query`: template + values, the text around it as the hull. */
const runRequest = (query: string, body: any, target: { datasetId?: number; dataSourceKey?: string }) => {
  const start = query.indexOf(MARK);
  const end = query.indexOf(END, start + MARK.length);
  if (start < 0 || end < 0 || query.indexOf(MARK, end) >= 0) {
    throw new Error('A table may read one registered statement only.');
  }
  const statement = JSON.parse(decode(query.slice(start + MARK.length, end)));
  const hull = query.slice(0, start) + '__BASE__' + query.slice(end + END.length);
  return {
    template: statement.t,
    values: statement.v,
    datasetId: target.datasetId,
    dataSourceKey: target.dataSourceKey,
    wrapper: hull.trim() === '__BASE__' ? undefined : hull,
    params: Array.isArray(body.params) && body.params.length ? body.params : undefined,
    limit: body.limit,
    offset: body.offset,
    timeoutMs: body.timeoutMs,
    queryName: body.queryName,
    componentId: body.componentId
  };
};

const runUrl = (): string => `${getBackendUrl()}/api/appbuilder/v2/pages/${(window as any).appBuilderPageId}/run`;

/** fetch() for /api/datasets/{id}/query: a registered statement goes to the page's run endpoint. */
export const datasetFetch = (input: string, init?: RequestInit): Promise<Response> => {
  const url = String(input);
  const dataset = DATASET_QUERY.exec(url);
  if (!dataset || typeof init?.body !== 'string' || !init.body.includes(MARK)) return fetch(input, init);
  const body = JSON.parse(init.body);
  let run;
  try {
    run = runRequest(String(body.query ?? ''), body, { datasetId: Number(dataset[1]) });
  } catch (error) {
    return Promise.reject(error);
  }
  const pageId = (window as any).appBuilderPageId;
  return fetch(url.replace(DATASET_QUERY, `/api/appbuilder/v2/pages/${pageId}/run`), { ...init, body: JSON.stringify(run) });
};

/** Rows the editor reads from an external source at most (the workbench ceiling). */
export const EXTERNAL_SOURCE_LIMIT = 5000;

const jsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/**
 * Reads an external data source (component.dataSource key), answering like the run endpoint.
 * The viewer sends the registered marker to the run endpoint; the editor sends free SQL to the source's admin workbench.
 */
export const dataSourceFetch = async (dataSourceKey: string, sql: string, init: Omit<RequestInit, 'body' | 'method'> = {}): Promise<Response> => {
  const request: RequestInit = {
    credentials: 'include',
    ...init,
    method: 'POST',
    headers: { ...getAuthHeaders(true), ...(init.headers as Record<string, string> | undefined) }
  };
  if (sql.includes(MARK)) {
    return fetch(runUrl(), { ...request, body: JSON.stringify(runRequest(sql, {}, { dataSourceKey })) });
  }
  const list = await fetch(`${getBackendUrl()}/api/datasources`, {
    credentials: 'include',
    headers: getAuthHeaders(false),
    signal: init.signal
  });
  if (!list.ok) return list;
  const sources = await list.json();
  const source = Array.isArray(sources) ? sources.find((s: any) => s && s.externalDatabaseName === dataSourceKey) : undefined;
  if (!source) {
    return jsonResponse(404, { success: false, message: `No external data source with the key '${dataSourceKey}'.` });
  }
  const response = await fetch(`${getBackendUrl()}/api/workbench/${encodeURIComponent(String(source.id))}/query`, {
    ...request,
    body: JSON.stringify({ sql, limit: EXTERNAL_SOURCE_LIMIT })
  });
  if (!response.ok) return response;
  const result = await response.json();
  const rows = Array.isArray(result?.rows) ? result.rows : [];
  return jsonResponse(200, {
    success: true,
    data: rows,
    rowCount: typeof result?.rowCount === 'number' ? result.rowCount : rows.length,
    columns: Array.isArray(result?.columns) ? result.columns : undefined,
    hasMore: typeof result?.truncated === 'boolean' ? result.truncated : undefined,
    datasourceKey: dataSourceKey
  });
};
