import { useCallback, useRef } from 'react';
import { getBackendUrl, getAuthHeaders } from '../../../utils/backend';
import { hasUnresolvedVars } from '../../../utils/textResolve';
import { toSqlFilter, ColumnType } from '../utils/filterModel';
import { withoutTrailingTerminator } from '../../../utils/sqlWrap';
import { sqlForVars, datasetFetch } from '../../../utils/registeredQuery';
import { distinctValuesSql, readDistinctRows, ValueCount } from '../utils/valuesFilter';
import { serverError } from './tableDataResponse';
import type { ComponentLike } from './tableDataRequest';

interface UseDistinctTableValuesOptions {
  component: ComponentLike & { dataset?: any; };
  buildQueryWithVisibleColumns: (query: string) => string;
  applyFiltersToQuery: (query: string) => string;
}

export function useDistinctTableValues({
  component,
  buildQueryWithVisibleColumns,
  applyFiltersToQuery,
}: UseDistinctTableValuesOptions) {
  // One answer per statement + column + other filters: reopening a filter does
  // not ask again. A failed answer is not kept.
  const distinctCache = useRef(new Map<string, Promise<{ values: ValueCount[]; capped: boolean }>>());
  const loadDistinctValues = useCallback(async (
    field: string,
    otherModel: Record<string, any> | null,
    columnType: ColumnType = () => 'string'
  ): Promise<{ values: ValueCount[]; capped: boolean } | null> => {
    const dataset = (component as any).dataset;
    const query = component.properties?.query;
    if (component.properties?.queryName || !dataset || !query) return null;
    if (hasUnresolvedVars(query, (window as any).capiscoSelectedRow)) return null;
    const finalQuery = buildQueryWithVisibleColumns(applyFiltersToQuery(
      sqlForVars(query, (window as any).capiscoSelectedRow)));
    const translation = toSqlFilter(otherModel, columnType);
    const sql = distinctValuesSql(withoutTrailingTerminator(finalQuery), field, translation.sql);
    if (!sql) return null;
    const key = JSON.stringify([dataset, sql, translation.parameter]);
    const known = distinctCache.current.get(key);
    if (known) return known;
    if (distinctCache.current.size > 50) distinctCache.current.clear();
    const run = (async () => {
      const body: Record<string, unknown> = {
        query: sql,
        pageId: (window as any).appBuilderPageId || undefined,
        componentId: component.id
      };
      if (translation.parameter.length > 0) body.params = translation.parameter;
      const response = await datasetFetch(`${getBackendUrl()}/api/datasets/${dataset}/query`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify(body),
        credentials: 'include'
      });
      if (!response.ok) throw await serverError(response);
      const result = await response.json();
      return readDistinctRows(Array.isArray(result?.rows) ? result.rows : [], field);
    })();
    distinctCache.current.set(key, run);
    run.catch(() => distinctCache.current.delete(key));
    return run;
  }, [component.id, (component as any).dataset, component.properties?.query, component.properties?.queryName,
    applyFiltersToQuery, buildQueryWithVisibleColumns]);

  return {
    loadDistinctValues,
  };
}
