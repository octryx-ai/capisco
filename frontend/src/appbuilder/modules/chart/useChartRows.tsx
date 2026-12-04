import type { PageQueryHandle } from '../../hooks/usePageData';
import type { TFunction } from 'i18next';
import type { ContainerComponent } from '../../types/component';
import React, { useEffect, useCallback } from 'react';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { hasUnresolvedVars } from '../../utils/textResolve';
import { serverError } from '../../utils/serverError';
import { sqlForVars, datasetFetch } from '../../utils/registeredQuery';
import { SAMPLE_DATA } from './chartSampleData';

interface UseChartRowsOptions {
  yFields: string[];
  y2Fields: string[];
  component: ContainerComponent;
  pageQuery: PageQueryHandle;
  setError: React.Dispatch<React.SetStateAction<string>>;
  editMode: boolean;
  setData: React.Dispatch<React.SetStateAction<any[]>>;
  t: TFunction<'translation', undefined>;
  setWaitingForSelection: React.Dispatch<React.SetStateAction<boolean>>;
  lastQueryRef: React.MutableRefObject<string>;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useChartRows({
  yFields,
  y2Fields,
  component,
  pageQuery,
  setError,
  editMode,
  setData,
  t,
  setWaitingForSelection,
  lastQueryRef,
  setLoading
}: UseChartRowsOptions) {
  const parseNumericFields = useCallback(
    (rows: any[]): any[] => {
      if (!Array.isArray(rows)) return [];
      return rows.map((r: any) => {
        const copy = { ...r };
        [...yFields, ...y2Fields].forEach(f => {
          if (copy[f] !== undefined && copy[f] !== null && typeof copy[f] !== 'number') {
            const n = Number(copy[f]);
            if (!Number.isNaN(n)) copy[f] = n;
          }
        });
        return copy;
      });
    },
    [component.properties?.yFields, component.properties?.y2Fields]
  );

  const loadData = useCallback(
    async (force?: boolean) => {
      // Path 1: named page query - the layer has already fetched the data.
      // The error from a previous render (definitions arrive asynchronously)
      // has to go.
      if (pageQuery.exists) {
        setError(null);
        return;
      }
      const datasetId = (component as any).dataset;
      const query = component.properties?.query;
      if (!datasetId || !query) {
        if (editMode) {
          setData(SAMPLE_DATA);
          setError(null);
        } else {
          setData([]);
          setError(t('widget.noDataSource', { defaultValue: 'No data source configured' }));
        }
        return;
      }
      const listenSource = component.properties?.listenTo || 'capiscoSelectedRow';
      const selectedRow = (window as any)[listenSource] || null;
      // While the query's placeholders have no value the SQL would be incomplete
      if (hasUnresolvedVars(query, selectedRow)) {
        setData([]);
        setError(null);
        setWaitingForSelection(true);
        // Otherwise the last query issued would stay remembered and the tile
        // would skip the reload when the same row is selected again.
        lastQueryRef.current = null;
        return;
      }
      setWaitingForSelection(false);
      const resolved = sqlForVars(query, selectedRow);
      if (!force && resolved === lastQueryRef.current) {
        return;
      }
      lastQueryRef.current = resolved;
      try {
        setLoading(true);
        setError(null);
        const limit = parseInt(component.properties?.dataLimit || '1000', 10);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: resolved, limit: Number.isNaN(limit) ? 1000 : limit }),
          credentials: 'include'
        });
        if (!resp.ok) {
          throw await serverError(resp);
        }
        const result = await resp.json();
        const rows = Array.isArray(result.rows) ? result.rows : [];
        // make sure the y values are numbers (NUMERIC arrives as a string)
        setData(parseNumericFields(rows));
      } catch (err) {
        setError(t('widget.chartLoadFailed', { defaultValue: 'The chart data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err)));
        setData([]);
      } finally {
        setLoading(false);
      }
    },
    [
      component.properties?.query,
      component.properties?.dataLimit,
      (component as any).dataset,
      editMode,
      component.properties?.listenTo,
      component.properties?.yFields
    ]
  );

  useEffect(() => {
    loadData(true);
  }, [loadData]);

  // Reload on row selection, filter change or data change
  useEffect(() => {
    const handler = () => loadData(false);
    const forcedHandler = () => loadData(true);
    document.addEventListener('row-selected', handler);
    document.addEventListener('appbuilder-filters-changed', forcedHandler);
    document.addEventListener('appbuilder-data-changed', forcedHandler);
    return () => {
      document.removeEventListener('row-selected', handler);
      document.removeEventListener('appbuilder-filters-changed', forcedHandler);
      document.removeEventListener('appbuilder-data-changed', forcedHandler);
    };
  }, [loadData]);

  return {
    parseNumericFields
  };
}
