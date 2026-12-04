import type { MutableRefObject } from 'react';
import { getBackendUrl, getAuthHeaders } from '../../../utils/backend';
import { datasetFetch, dataSourceFetch } from '../../../utils/registeredQuery';
import { TableDataResponse, serverError, readResultColumns } from './tableDataResponse';
import type { ComponentLike } from './tableDataRequest';

interface CreateTableQueryRunnerOptions {
  requests: MutableRefObject<Set<AbortController>>;
  hasDataset: boolean;
  component: ComponentLike & { dataset?: any; };
}

export function createTableQueryRunner({
  requests,
  hasDataset,
  component,
}: CreateTableQueryRunnerOptions) {
  // Run an SQL statement over the configured path (dataset/data source).
  // The return value includes hasMore: the server has always delivered
  // that field, it was simply thrown away here - and with it the only
  // information about whether the result is complete.
  const runSql = async (
    sql: string,
    limit?: number,
    parameter?: unknown[],
    timeoutMs?: number
  ): Promise<TableDataResponse> => {
    const controller = new AbortController();
    requests.current.add(controller);
    try {
      if (hasDataset) {
        const requestBody: any = { query: sql };
        if (limit !== undefined) requestBody.limit = limit;
        // The database stops when the budget is spent, instead of computing
        // on for a browser that has long stopped waiting.
        if (timeoutMs !== undefined) requestBody.timeoutMs = timeoutMs;
        // NEVER put values into the statement text: they travel separately
        // and are bound as PreparedStatement parameters in the backend.
        if (parameter && parameter.length > 0) requestBody.params = parameter;
        const response = await datasetFetch(`${getBackendUrl()}/api/datasets/${(component as any).dataset}/query`, {
          method: 'POST',
          headers: getAuthHeaders(true),
          body: JSON.stringify({...requestBody,pageId:(window as any).appBuilderPageId || undefined,componentId:component.id}),
          credentials: 'include',
          signal: controller.signal
        });
        if (!response.ok) {
          throw await serverError(response);
        }
        const result = await response.json();
        const rows = Array.isArray(result.rows) ? result.rows : [];
        return {
          rows,
          columns: readResultColumns(result.columns, rows),
          hasMore: typeof result?.hasMore === 'boolean' ? result.hasMore : undefined
        };
      }
      const response = await dataSourceFetch(String(component.dataSource), sql, { signal: controller.signal });
      if (!response.ok) {
        throw await serverError(response);
      }
      const result = await response.json();
      const rows = Array.isArray(result?.data) ? result.data : [];
      return {
        rows,
        columns: readResultColumns(result?.columns, rows),
        hasMore: typeof result?.hasMore === 'boolean' ? result.hasMore : undefined
      };
    } finally {
      requests.current.delete(controller);
    }
  };

  return {
    runSql,
  };
}
