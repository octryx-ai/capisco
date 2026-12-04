import type { PageQueryHandle } from '../../hooks/usePageData';
import type { TFunction } from 'i18next';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { useAppBuilderStore } from '../../store';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';

interface UseGraphRowsOptions {
  loadEpoch: React.MutableRefObject<number>;
  editMode: boolean;
  props: Record<string, any>;
  datasetId: any;
  setRows: React.Dispatch<React.SetStateAction<any[]>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
  t: TFunction<"translation", undefined>;
  lastStatementRef: React.MutableRefObject<string>;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  namedQuery: PageQueryHandle;
}

export function useGraphRows({
  loadEpoch,
  editMode,
  props,
  datasetId,
  setRows,
  setError,
  t,
  lastStatementRef,
  setLoading,
  namedQuery,
}: UseGraphRowsOptions) {
  const load = useCallback(async (force?: boolean) => {
    const epoch = ++loadEpoch.current;
    if (editMode) return;
    const store = useAppBuilderStore.getState();
    const queryName = props.queryName;

    if (queryName) {
      if (force && store.pageQueries?.[queryName]) await store.runPageQuery(queryName, { force });
      return;
    }

    const own = props.query;
    if (!datasetId || !own) {
      setRows([]);
      setError(t('widget.noDataSource', { defaultValue: 'No data source configured' }));
      return;
    }
    const statement = sqlFor(own, (window as any).capiscoSelectedRow);
    if (!force && statement === lastStatementRef.current) return;
    lastStatementRef.current = statement;
    // The previous rows stay until the answer is there: clearing them here tore
    // the drawing down for every reload (and re-ran the layout twice).
    try {
      setLoading(true);
      setError(null);
      const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
        method: 'POST',
        headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ query: statement })
      });
      if (!resp.ok) throw new Error(t('widget.queryFailed', { defaultValue: 'The query failed (HTTP {{status}})', status: resp.status }));
      const payload = await resp.json();
      if (epoch !== loadEpoch.current) return;
      setRows(Array.isArray(payload?.rows) ? payload.rows : Array.isArray(payload?.data) ? payload.data : []);
    } catch (e) {
      if (epoch !== loadEpoch.current) return;
      setError(e instanceof Error ? e.message : String(e));
      setRows([]);
    } finally {
      if (epoch === loadEpoch.current) setLoading(false);
    }

  }, [editMode, props.queryName, props.query, datasetId]);

  useEffect(() => { if (!props.queryName) void load(true); return () => { loadEpoch.current++; }; }, [load, props.queryName]);

  useEffect(() => {
    if (props.queryName) return;
    const onChange = () => { void load(true); };
    // A page parameter only reloads when the filled statement changed (date range, switches)
    const onParam = () => { void load(false); };
    document.addEventListener('row-selected', onChange);
    document.addEventListener('appbuilder-filters-changed', onChange);
    document.addEventListener('appbuilder-data-changed', onChange);
    document.addEventListener('page-param-changed', onParam);
    return () => {
      document.removeEventListener('row-selected', onChange);
      document.removeEventListener('appbuilder-filters-changed', onChange);
      document.removeEventListener('appbuilder-data-changed', onChange);
      document.removeEventListener('page-param-changed', onParam);
    };
  }, [load, props.queryName]);

  // Named query: the last SETTLED rows. While a rerun is in flight the store
  // may already report no rows (a context-bound query restarts empty); keeping
  // the previous answer keeps the drawing instead of tearing it down to a
  // "Loading" placeholder and rebuilding it - with a new layout run - twice.
  const settledNamedRows = useRef<any[]>([]);
  const namedRows = useMemo(() => {
    if (!props.queryName || !namedQuery.exists || namedQuery.error) return (settledNamedRows.current = []);
    if (namedQuery.loading) return settledNamedRows.current;
    return (settledNamedRows.current = Array.isArray(namedQuery.data) ? namedQuery.data : []);
  }, [props.queryName, namedQuery.exists, namedQuery.loading, namedQuery.error, namedQuery.data]);

  return {
    namedRows,
    load,
  };
}
