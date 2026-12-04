import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { hasUnresolvedVars } from '../utils/textResolve';
import { usePageQuery } from './usePageData';
import { serverError } from '../utils/serverError';
import { sqlForVars, datasetFetch } from '../utils/registeredQuery';

/**
 * The one row a detail tile fills its placeholders from: the page's selected row (by default `capiscoSelectedRow`), or
 * the record its own query loads for that selection. With a query but no selection it still loads, because detail pages
 * bind tiles through `${param.<name>}`.
 */
export interface DetailRow {
  /** Record for the placeholders - null as long as none is determined. */
  row: Record<string, any> | null;
  /** Why there is no record (already translated), otherwise null. */
  message: string | null;
}

interface DetailSource {
  properties?: Record<string, any>;
}

export const useDetailRow = (component: DetailSource, editMode?: boolean, sampleRow?: Record<string, any>): DetailRow => {
  const { t } = useTranslation();
  const queryName = String(component.properties?.queryName || '');
  const named = usePageQuery(queryName);
  const requiredName = String(component.properties?.requiredQuery || '');
  const required = usePageQuery(requiredName);
  const auth = useAuth();
  const getBackendUrl = auth?.getBackendUrl;
  const getApiHeaders = auth?.getApiHeaders;

  const [row, setRow] = useState<Record<string, any> | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // The most recently sent query - the same one is not sent again. Without
  // this guard the one-second poll below queries the database once a second.
  const lastQuery = useRef<string | null>(null);
  const sequence = useRef(0);

  const dataset = component.properties?.dataset;
  const detailQuery = component.properties?.detailQuery;

  const apply = useCallback(
    async (data: Record<string, any> | null) => {
      if (queryName) return;
      if (!dataset || !detailQuery) {
        sequence.current++;
        setRow(data);
        setMessage(null);
        return;
      }
      // Without values for all placeholders the query would be broken
      // ("WHERE ID = "). Whether nothing has been selected yet or the selection
      // lacks the key is a difference to the user - hence two different messages.
      if (hasUnresolvedVars(detailQuery, data)) {
        sequence.current++;
        lastQuery.current = null;
        setRow(null);
        setMessage(
          data && Object.keys(data).length > 0
            ? t('detailRow.noKeyForSelection', { defaultValue: 'No data available for the selected row' })
            : t('detailRow.selectRow', { defaultValue: 'Please select a row' })
        );
        return;
      }
      const query = sqlForVars(detailQuery, data);
      if (`${dataset}:${query}` === lastQuery.current) return;
      lastQuery.current = `${dataset}:${query}`;
      const current = ++sequence.current;
      setRow(null);
      setMessage(t('widget.loadingData', { defaultValue: 'Loading data...' }));
      try {
        const backendUrl = typeof getBackendUrl === 'function' ? getBackendUrl() : '';
        const headers = typeof getApiHeaders === 'function' ? getApiHeaders() : {};
        const response = await datasetFetch(`${backendUrl}/api/datasets/${dataset}/query`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: query, limit: 1 }),
          credentials: 'include'
        });
        if (!response.ok) throw await serverError(response);
        const result = await response.json();
        if (current !== sequence.current) return;
        const first = Array.isArray(result.rows) && result.rows.length > 0 ? result.rows[0] : null;
        setRow(first);
        setMessage(first ? null : t('noDataMessage', { defaultValue: 'No data available' }));
      } catch (error) {
        if (current !== sequence.current) return;
        setRow(null);
        setMessage(t('detailRow.loadError', { defaultValue: 'Failed to load details: ' }) + (error instanceof Error ? error.message : String(error)));
      }
    },
    [queryName, dataset, detailQuery, getBackendUrl, getApiHeaders, t]
  );

  useEffect(() => {
    if (queryName) return;
    const source = component.properties?.listenTo || 'capiscoSelectedRow';

    const lookUp = () => {
      const data = (window as any)[source];
      if (data) {
        apply(data);
      } else if (!editMode && dataset && detailQuery) {
        // The query depends on page parameters rather than on a selection.
        apply({});
      } else if (editMode) {
        sequence.current++;
        lastQuery.current = null;
        setRow(sampleRow || null);
        setMessage(null);
      } else {
        sequence.current++;
        lastQuery.current = null;
        setRow(null);
        setMessage(t('detailRow.selectRow', { defaultValue: 'Please select a row' }));
      }
    };

    lookUp();
    const onSelection = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail && Object.prototype.hasOwnProperty.call(detail, 'data')) apply(detail.data || {});
    };
    document.addEventListener('row-selected', onSelection as EventListener);
    // Not every table fires the event - so the global variable is watched as
    // well (the same pattern as in the table modules).
    const ticker = setInterval(lookUp, 1000);
    return () => {
      sequence.current++;
      lastQuery.current = null;
      document.removeEventListener('row-selected', onSelection as EventListener);
      clearInterval(ticker);
    };
    // sampleRow is a constant of the calling component and deliberately
    // not in the dependencies - otherwise the effect would rerun on every
    // render.
  }, [queryName, component.properties?.listenTo, editMode, dataset, detailQuery, apply, t]);

  if (queryName && requiredName && (!required.exists || required.loading || required.error || !required.row))
    return {
      row: null,
      message: required.loading
        ? t('widget.loadingData', { defaultValue: 'Loading data...' })
        : required.error || t('noDataMessage', { defaultValue: 'No data available' })
    };
  if (queryName)
    return {
      row: !named.exists || named.loading || named.error ? null : named.row,
      message: !named.exists
        ? t('workbench.bindingMissing', { defaultValue: 'The configured page query is unavailable.' })
        : named.loading
          ? t('widget.loadingData', { defaultValue: 'Loading data...' })
          : named.error || (named.row ? null : t('noDataMessage', { defaultValue: 'No data available' }))
    };
  return { row, message };
};
