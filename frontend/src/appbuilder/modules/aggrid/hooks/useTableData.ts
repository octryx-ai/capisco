import { UseTableDataParams, NO_SERVER_STATE, UseTableDataResult } from './tableDataRequest';
export type { LoadState, ServerState, ServerPaginationParams, UseTableDataResult } from './tableDataRequest';
import { integer, wrapForPage } from './tablePageSql';
import { ServerError, TableDataResponse } from './tableDataResponse';
import { useDistinctTableValues } from './useDistinctTableValues';
import { loadNamedTableQuery } from './loadNamedTableQuery';
import { createTableQueryRunner } from './createTableQueryRunner';
import { countTableRows } from './countTableRows';

import { useCallback, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { detectColumnDataTypes, parseColumnConfigs } from '../shared/gridColumnDefinitions';
import { hasUnresolvedVars } from '../../../utils/textResolve';
import { isTruncated, tileLimit } from '../../../utils/rowLimit';
import { toSqlFilter, toOrderBy } from '../utils/filterModel';
import { withoutTrailingTerminator } from '../../../utils/sqlWrap';
import { translate } from '../../../utils/translate';
import { queryInterruptionMessage } from '../utils/queryInterruption';
import { CountMode } from '../utils/serverMode';
import { sqlForVars } from '../../../utils/registeredQuery';

// A reload or navigation aborts in-flight reads; the browser then rejects them with "Failed to fetch". That is the
// page leaving, not a data error: no console error, no error state for a page that is going away.
let pageLeaving = false;
if (typeof window !== 'undefined') {
  const leaving = () => {
    pageLeaving = true;
  };
  window.addEventListener('beforeunload', leaving);
  window.addEventListener('pagehide', leaving);
  window.addEventListener('pageshow', () => {
    pageLeaving = false;
  });
}

export const useTableData = ({
  component,
  editMode,
  applyFiltersToQuery,
  buildQueryWithVisibleColumns,
  requiredFiltersSatisfied,
  setRowData,
  setError,
  setLoading,
  loadingRef,
  setColumnDataTypes,
  onColumnsLoaded,
  serverPagination,
  setLoadState,
  setOverLimit,
  limitOverride
}: UseTableDataParams): UseTableDataResult => {
  const { t, i18n } = useTranslation();
  /** The running total count - never awaited by the load itself. */
  const countRef = useRef<Promise<void>>(Promise.resolve());
  /** The total of the set on screen, so paging within it does not count again. */
  const countedRef = useRef<{ marker: string; total: number | null; capped: boolean; skipped: boolean } | null>(null);
  const countSourceRef = useRef<string | null>(null);
  // Compare the actual request inputs, not callback identities: formatting or
  // schema updates recreate callbacks without changing the requested result.
  const getRequestScope = () => {
    let scopedQuery = component.properties?.query || '';
    try {
      scopedQuery = buildQueryWithVisibleColumns(applyFiltersToQuery(sqlForVars(scopedQuery, (window as any).capiscoSelectedRow)));
    } catch {
      /* The normal load path reports invalid/incomplete queries. */
    }
    return JSON.stringify([
      component.id,
      component.dataSource,
      component.dataset,
      component.properties?.query,
      component.properties?.queryName,
      component.properties?._reloadTimestamp,
      scopedQuery,
      editMode,
      limitOverride,
      component.properties?.dataLimit,
      serverPagination?.pageSize,
      serverPagination?.sort,
      serverPagination?.filterModel,
      serverPagination?.countMode,
      serverPagination?.countCap,
      serverPagination?.countBudgetMs
    ]);
  };
  const requestScope = getRequestScope();
  const liveRequest = useRef({ getScope: getRequestScope, page: serverPagination?.page });
  liveRequest.current = { getScope: getRequestScope, page: serverPagination?.page };
  const requestRevision = useRef(0);
  const mounted = useRef(true);
  const requests = useRef(new Set<AbortController>());
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      ++requestRevision.current;
      requests.current.forEach(controller => controller.abort());
      requests.current.clear();
      loadingRef.current = false;
    };
  }, []);
  const loadData = useCallback(
    async (options?: { reuseNamedSnapshot?: boolean }) => {
      // A row-selection event can change placeholders before React renders.
      // Capture the SQL context at invocation, then compare with the latest
      // render's resolver, which also sees the current selection values.
      const startedScope = getRequestScope();
      if (!mounted.current || loadingRef.current || liveRequest.current.getScope() !== startedScope || liveRequest.current.page !== serverPagination?.page)
        return;
      const revision = ++requestRevision.current;
      const originalPage = serverPagination?.page;
      let resetPage: number | undefined;
      const isCurrent = () =>
        mounted.current &&
        requestRevision.current === revision &&
        liveRequest.current.getScope() === startedScope &&
        (liveRequest.current.page === originalPage || (resetPage !== undefined && liveRequest.current.page === resetPage));

      // Path 1: named page query. The layer fetches the data centrally (one
      // request per query instead of per widget) - here we only take it over.
      const queryName = component.properties?.queryName;
      if (queryName)
        return loadNamedTableQuery({
          queryName,
          component,
          options,
          loadingRef,
          setLoading,
          setError,
          isCurrent,
          setRowData,
          onColumnsLoaded,
          setColumnDataTypes,
          setLoadState,
          mounted,
          requestRevision,
          revision
        });

      const hasDataset = !!(component as any).dataset;
      const hasDataSource = !!component.dataSource;
      if ((!hasDataset && !hasDataSource) || !component.properties?.query) {
        if (editMode) {
          const sampleRows = [
            { column1: 'Row 1', column2: 'Value 1', column3: 100 },
            { column1: 'Row 2', column2: 'Value 2', column3: 200 }
          ];
          setRowData(sampleRows);
          setError(null);
        } else {
          setRowData([]);
          setError(translate('table.noDatasetOrQuery', 'No dataset, data source or query defined'));
        }
        setLoadState?.({ truncated: false, limit: null });
        return;
      }

      try {
        setLoading(true);
        document.dispatchEvent(new CustomEvent('appbuilder-query-refresh', { detail: { componentId: component.id } }));
        loadingRef.current = true;
        setError(null);
        const reqCheck = requiredFiltersSatisfied();
        if (!reqCheck.ok) {
          setLoading(false);
          loadingRef.current = false;
          setError(null);
          return;
        }

        let dataResult: TableDataResponse;
        // Do not send a query with unfilled placeholders (e.g. no row selected)
        if (hasUnresolvedVars(component.properties.query, (window as any).capiscoSelectedRow)) {
          // Leaving the rows of the PREVIOUS selection in place would be a false
          // statement: the tile would show figures for a record that is no
          // longer selected anywhere - after switching tenant in the filter bar
          // even for a different tenant than the one chosen.
          setRowData([]);
          setLoading(false);
          loadingRef.current = false;
          setError(null);
          setLoadState?.({ truncated: false, limit: null });
          return;
        }
        const substituted = sqlForVars(component.properties.query, (window as any).capiscoSelectedRow);
        const queryWithFilters = applyFiltersToQuery(substituted);
        const finalQuery = buildQueryWithVisibleColumns(queryWithFilters);

        const { runSql } = createTableQueryRunner({
          requests,
          hasDataset,
          component
        });

        /**
         * The established path: one query with a load limit, filtering happens
         * afterwards in the browser. It remains the fallback when server-side
         * is not possible - including its notice that the result may be
         * truncated.
         */
        const imBrowser = async (): Promise<TableDataResponse> => {
          const limit = limitOverride ?? tileLimit(component.properties?.dataLimit);
          const result = await runSql(finalQuery, hasDataset && limit !== null ? limit : undefined);
          if (!isCurrent()) return result;
          const wasTruncated = isTruncated({
            hasMore: result.hasMore,
            rows: result.rows.length,
            limit: limit
          });
          setLoadState?.({ truncated: wasTruncated, limit });
          // The one place the size is measured, and it costs nothing: the
          // server put `hasMore` beside the rows of the load that had to happen
          // anyway. Everything the automatic mode decides hangs off this.
          setOverLimit?.(wasTruncated);
          return result;
        };

        const sp = serverPagination;
        // Server-side only works via a dataset: an external data source takes
        // no filter parameters.
        const translation = sp?.enabled && hasDataset ? toSqlFilter(sp.filterModel, sp.columnType) : null;

        if (sp?.enabled && translation && translation.unresolved.length > 0) {
          // At least one column condition could not be translated. Simply dropping it would mean the server
          // returns more rows than the user asked for and the tile presents that as their result.
          sp.setServerState({
            ...NO_SERVER_STATE,
            openColumns: translation.unresolved,
            reason: 'translation'
          });
          sp.setTotal(null);
          dataResult = await imBrowser();
        } else if (sp?.enabled && translation) {
          const configs = parseColumnConfigs(component.properties?.columnConfigs);
          const ordering = toOrderBy(sp.sort ?? [], Object.fromEntries(Object.entries(configs).map(([field, config]) => [field, config?.sortNulls])));
          const base = withoutTrailingTerminator(finalQuery);
          const sourceKey = JSON.stringify([component.dataset, component.dataSource]);
          // Slow-count knowledge belongs to one source, even when another
          // dataset accepts exactly the same SQL. Keep the public string ref
          // compatible while dropping knowledge inherited from a different source.
          if (countSourceRef.current !== sourceKey) {
            if (countSourceRef.current !== null) sp.slowCountRef.current = null;
            countSourceRef.current = sourceKey;
          }
          // If the set changes (base query OR column filter), the paging
          // position has to go back to the start - page 7 of a set that no
          // longer exists would be empty and look like "no matches".
          const setMarker = `${sourceKey} ${base} ${translation.sql} ${JSON.stringify(translation.parameter)}`;
          const baseChanged = sp.lastBaseQueryRef.current !== setMarker;
          const effPage = baseChanged ? 0 : sp.page;
          sp.lastBaseQueryRef.current = setMarker;
          if (baseChanged && sp.page !== 0) {
            resetPage = 0;
            sp.setPage(0);
          }

          const countMode = sp.countMode ?? CountMode.CAPPED;
          const cap = countMode === CountMode.CAPPED ? integer(sp.countCap ?? 10000, 1) : null;
          // Has the count for THIS query already shown itself to be too expensive? Then it is not asked for
          // again.
          const countIsSlow = sp.slowCountRef.current === base;
          // Paging within the same set: its total is known already.
          const known = countedRef.current?.marker === setMarker ? countedRef.current : null;

          try {
            // One row more than is shown. That single row answers "is there a
            // next page" - the only thing the total was needed for besides
            // naming a figure, and it comes for free with the page.
            const pageRows = await runSql(
              wrapForPage(base, translation.sql, ordering.sql, sp.pageSize, effPage, sp.pageSize + 1),
              undefined,
              translation.parameter
            );
            if (!isCurrent()) return;
            const hasNextPage = pageRows.rows.length > sp.pageSize;
            dataResult = { ...pageRows, rows: hasNextPage ? pageRows.rows.slice(0, sp.pageSize) : pageRows.rows };

            const skip = countMode === CountMode.OFF || countIsSlow;
            const counting = !skip && known === null;
            sp.setTotal(known && !skip ? known.total : null);
            sp.setServerState({
              active: true,
              openColumns: [],
              reason: null,
              countSkipped: skip || (known?.skipped ?? false),
              hasNextPage,
              totalCapped: !skip && (known?.capped ?? false),
              countPending: counting
            });
            // Paged on the server: this IS the page that was asked for, so
            // there is nothing cut off from it. Whether a total stands beside
            // it is a separate question, and countSkipped answers it.
            setLoadState?.({ truncated: false, limit: null });

            if (counting) {
              // NOT awaited: the page goes on screen now, the pager learns its
              // total when the count is done - or learns that there is none.
              countRef.current = countTableRows({
                isCurrent,
                sp,
                setMarker,
                runSql,
                base,
                translation,
                cap,
                countedRef,
                imBrowser,
                setRowData,
                onColumnsLoaded,
                setColumnDataTypes,
                setError
              });
            } else {
              countRef.current = Promise.resolve();
            }
          } catch (error) {
            if (!isCurrent()) return;
            // 400 means the server REJECTED the query, it did not fail on it - e.g. because the dataset
            // combines several sources. In that case go back to filtering in the browser.
            if (error instanceof ServerError && error.status === 400) {
              sp.setServerState({ ...NO_SERVER_STATE, reason: 'rejected' });
              sp.setTotal(null);
              sp.lastBaseQueryRef.current = null;
              dataResult = await imBrowser();
            } else {
              throw error;
            }
          }
        } else {
          sp?.setServerState(NO_SERVER_STATE);
          dataResult = await imBrowser();
        }

        if (!isCurrent()) return;
        // Measurable in the browser (performance.getEntriesByType('mark')):
        // when the rows were handed over, against grid:<id>:first-rendered.
        try {
          performance.mark(`grid:${(component as any).id ?? '?'}:data`);
        } catch {
          /* no Performance API */
        }
        const data = dataResult.rows;
        setRowData(data);
        if (dataResult.columns !== undefined) onColumnsLoaded?.(dataResult.columns);
        setError(null);

        if (data.length > 0) {
          setColumnDataTypes(detectColumnDataTypes(data));
        }
      } catch (error) {
        if (!isCurrent() || pageLeaving || (error as { name?: string })?.name === 'AbortError') return;
        console.error('Error loading table data:', error);
        // The server sends an i18n key beside the English sentence, so the
        // reader gets the diagnosis in their own language and the sentence is
        // the fallback rather than the only option.
        const readable =
          error instanceof ServerError ? queryInterruptionMessage(error.kind, error.sqlState, i18n?.resolvedLanguage || i18n?.language || 'en') : null;
        const errorMessage =
          error instanceof ServerError && error.errorKey
            ? t(error.errorKey, { defaultValue: readable || error.message })
            : readable || (error instanceof Error ? error.message : t('widget.dataLoadError', { defaultValue: 'The data could not be loaded' }));
        setError(errorMessage);
        // After a failure the earlier information no longer describes the rows
        // now on screen - better to claim nothing. The same goes for the
        // server mode: if it stayed "active", AG Grid would no longer filter,
        // and leftover rows would look like the filter's result.
        setLoadState?.({ truncated: false, limit: null });
        serverPagination?.setServerState(NO_SERVER_STATE);
        serverPagination?.setTotal(null);
        // setOverLimit is deliberately NOT reset here. It is a measurement of
        // the data, and a failed request measured nothing - claiming "fits
        // under the limit" would put the tile back to filtering in the browser
        // on the strength of a load that never happened.
      } finally {
        if (mounted.current && requestRevision.current === revision) {
          setLoading(false);
          loadingRef.current = false;
        }
      }
    },
    [
      requestScope,
      component.properties?.query,
      component.properties?.queryName,
      i18n?.resolvedLanguage,
      i18n?.language,
      component.properties?.dataLimit,
      component.properties?.columnConfigs,
      limitOverride,
      setLoadState,
      setOverLimit,
      component.dataSource,
      (component as any).dataset,
      serverPagination?.enabled,
      serverPagination?.countMode,
      serverPagination?.countCap,
      serverPagination?.countBudgetMs,
      serverPagination?.page,
      serverPagination?.pageSize,
      // Sorting and column filters shape the query - as a string, so that the
      // same content in a new object does not trigger a reload.
      JSON.stringify(serverPagination?.sort ?? []),
      JSON.stringify(serverPagination?.filterModel ?? null),
      editMode,
      applyFiltersToQuery,
      buildQueryWithVisibleColumns,
      requiredFiltersSatisfied,
      setRowData,
      setError,
      setLoading,
      loadingRef,
      setColumnDataTypes,
      onColumnsLoaded
    ]
  );

  const whenCounted = useCallback(() => countRef.current, []);

  const { loadDistinctValues } = useDistinctTableValues({
    component,
    buildQueryWithVisibleColumns,
    applyFiltersToQuery
  });

  return {
    loadData,
    whenCounted,
    loadDistinctValues
  };
};
