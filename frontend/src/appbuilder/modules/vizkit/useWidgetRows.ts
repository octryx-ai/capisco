import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePageQuery } from '../../hooks/usePageData';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { columnsOf } from './columns';
import type { ColumnMeta } from './columns';

/**
 * Data path of the family (the same as radar, sankey, treemap ...): a named page query takes precedence -
 * SQL or kind 'chart' - otherwise dataset + own SQL. Additionally hands out the chart answer's column
 * description, so a widget can find its x / split / metric columns without configured fields.
 */
export interface WidgetRows {
  rows: any[];
  columns: ColumnMeta[];
  loading: boolean;
  error: string | null;
  /** the rows are the built-in sample (editor without data) */
  sample: boolean;
  truncated: boolean;
}

export const useWidgetRows = (component: any, editMode: boolean, sample: any[]): WidgetRows => {
  const { t } = useTranslation();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);
  const pageQuery = usePageQuery(component.properties?.queryName);

  const load = useCallback(
    async (force?: boolean) => {
      if (pageQuery.exists) {
        setError(null);
        return;
      }
      const datasetId = component.dataset;
      const query = component.properties?.query;
      if (!datasetId || !query) {
        setRows([]);
        setError(editMode ? null : t('widget.noDataSource', { defaultValue: 'No data source configured' }));
        return;
      }
      const listenSource = component.properties?.listenTo || 'capiscoSelectedRow';
      const selectedRow = (window as any)[listenSource] || null;
      const resolved = sqlFor(query, selectedRow);
      if (!force && resolved === lastQueryRef.current) return;
      lastQueryRef.current = resolved;
      try {
        setLoading(true);
        setError(null);
        const limit = parseInt(component.properties?.dataLimit || '5000', 10);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: resolved, limit: Number.isNaN(limit) ? 5000 : limit }),
          credentials: 'include'
        });
        if (!resp.ok) throw await serverError(resp);
        const result = await resp.json();
        setRows(Array.isArray(result.rows) ? result.rows : []);
      } catch (err) {
        setError(t('widget.loadFailed', { defaultValue: 'The data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err)));
        setRows([]);
      } finally {
        setLoading(false);
      }
    },
    [pageQuery.exists, component.dataset, component.properties?.query, component.properties?.dataLimit, component.properties?.listenTo, editMode]
  );

  useEffect(() => { void load(true); }, [load]);

  useEffect(() => {
    const onSelection = () => void load(false);
    const onRefresh = () => void load(true);
    document.addEventListener('row-selected', onSelection);
    document.addEventListener('appbuilder-filters-changed', onRefresh);
    document.addEventListener('appbuilder-data-changed', onRefresh);
    return () => {
      document.removeEventListener('row-selected', onSelection);
      document.removeEventListener('appbuilder-filters-changed', onRefresh);
      document.removeEventListener('appbuilder-data-changed', onRefresh);
    };
  }, [load]);

  const columns = useMemo(() => columnsOf(pageQuery), [pageQuery.chart]);
  const source = pageQuery.exists ? pageQuery.data : rows;
  const useSample = source.length === 0 && editMode;
  return {
    rows: useSample ? sample : source,
    columns: useSample ? [] : columns,
    loading: loading || pageQuery.loading,
    error: pageQuery.exists ? pageQuery.error : error,
    sample: useSample,
    truncated: pageQuery.exists ? pageQuery.truncated : false
  };
};
