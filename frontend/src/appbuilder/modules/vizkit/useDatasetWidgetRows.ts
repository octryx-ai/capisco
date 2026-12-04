import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { usePageQuery } from '../../hooks/usePageData';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';

/**
 * Data path: a named page query takes precedence, otherwise dataset + own SQL.
 * Reacts to row selection, filter changes and data changes.
 */
export function useDatasetWidgetRows(
  component: { dataset?: string; properties?: Record<string, any> },
  editMode: boolean,
  sample: any[],
  defaultLimit: number,
  limitProperty: 'dataLimit' | 'rowLimit' = 'dataLimit'
) {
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
        const limit = parseInt(component.properties?.[limitProperty] || String(defaultLimit), 10);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: resolved, limit: Number.isNaN(limit) ? defaultLimit : limit }),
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
    [
      pageQuery.exists,
      component.dataset,
      component.properties?.query,
      component.properties?.[limitProperty],
      component.properties?.listenTo,
      editMode,
      defaultLimit
    ]
  );

  useEffect(() => {
    void load(true);
  }, [load]);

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

  const source = pageQuery.exists ? pageQuery.data : rows;
  const effective = source.length > 0 ? source : editMode ? sample : [];
  return {
    rows: effective,
    loading: loading || pageQuery.loading,
    error: pageQuery.exists ? pageQuery.error : error
  };
}
