import type { TFunction } from 'i18next';
import type { ContainerComponent } from '../../types/component';
import React, { useCallback } from 'react';
import { hasUnresolvedVars } from '../../utils/textResolve';
import { serverError } from '../../utils/serverError';
import { sqlForVars, datasetFetch } from '../../utils/registeredQuery';

interface UseContentViewDataOptions {
  component: ContainerComponent;
  setSelectedData: React.Dispatch<any>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string>>;
  t: TFunction<"translation", undefined>;
  lastData: React.MutableRefObject<any>;
  lastDetailQueryRef: React.MutableRefObject<string>;
  getBackendUrl: any;
  getApiHeaders: any;
}

export function useContentViewData({
  component,
  setSelectedData,
  setStatusMessage,
  t,
  lastData,
  lastDetailQueryRef,
  getBackendUrl,
  getApiHeaders,
}: UseContentViewDataOptions) {
  const applyIncomingData = useCallback(async (data: any) => {
    // Path 1: named page query - use the first row as the detail record. The
    // query itself runs centrally in the layer and reacts to the selection
    // there.
    const queryName = component.properties?.queryName;
    if (queryName) return; // The shared query bridge owns execution and its latest snapshot.

    const datasetId = component.properties?.dataset;
    const detailQuery = component.properties?.detailQuery;
    if (!datasetId || !detailQuery) {
      setSelectedData(data);
      setStatusMessage(null);
      return;
    }
    // Without values for all placeholders the query would be broken (e.g. "WHERE ID = ").
    if (hasUnresolvedVars(detailQuery, data)) {
      const hasSelection = data && Object.keys(data).length > 0;
      setSelectedData(null);
      setStatusMessage(hasSelection
        ? t('detailRow.noKeyForSelection', { defaultValue: 'No data available for the selected row' })
        : t('detailRow.selectRow', { defaultValue: 'Please select a row' }));
      return;
    }
    lastData.current = data;
    const resolved = sqlForVars(detailQuery, data);
    if (resolved === lastDetailQueryRef.current) {
      return; // unchanged -> do not query again
    }
    lastDetailQueryRef.current = resolved;
    try {
      setStatusMessage(t('detailRow.loading', { defaultValue: 'Loading details...' }));
      const backendUrl = typeof getBackendUrl === 'function' ? getBackendUrl() : '';
      const headers = typeof getApiHeaders === 'function' ? getApiHeaders() : {};
      const resp = await datasetFetch(`${backendUrl}/api/datasets/${datasetId}/query`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: resolved, limit: 1 }),
        credentials: 'include'
      });
      if (!resp.ok) {
        throw await serverError(resp);
      }
      const result = await resp.json();
      const row = Array.isArray(result.rows) && result.rows.length > 0 ? result.rows[0] : null;
      if (row) {
        setSelectedData(row);
        setStatusMessage(null);
      } else {
        setSelectedData(null);
        setStatusMessage(t('noDataMessage', { defaultValue: 'No data available' }));
      }
    } catch (err) {
      setSelectedData(null);
      setStatusMessage(t('detailRow.loadError', { defaultValue: 'Failed to load details: ' }) + (err instanceof Error ? err.message : String(err)));
    }
  }, [component.properties?.dataset, component.properties?.detailQuery, component.properties?.queryName, getBackendUrl, getApiHeaders, t]);

  return {
    applyIncomingData,
  };
}
