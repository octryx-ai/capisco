import type { ContainerComponent } from '../../../types/component';
import React, { useEffect, useCallback, useRef, useMemo } from 'react';
import type { ServerState } from '../hooks/useTableData';
import { nextLimit } from '../../../utils/rowLimit';

interface UseTableLimitsOptions {
  loadState: { truncated: boolean; limit: number | null; };
  serverState: ServerState;
  rowData: any[];
  serverTotal: number;
  serverPage: number;
  serverPageSize: number;
  setLimitOverride: React.Dispatch<React.SetStateAction<number>>;
  serverMode: boolean;
  component: ContainerComponent;
  loadingRef: React.MutableRefObject<boolean>;
  loadData: (options?: { reuseNamedSnapshot?: boolean; }) => Promise<void>;
  setOverLimit: React.Dispatch<React.SetStateAction<boolean>>;
  slowCountRef: React.MutableRefObject<string>;
  limitOverride: number;
}

export function useTableLimits({
  loadState,
  serverState,
  rowData,
  serverTotal,
  serverPage,
  serverPageSize,
  setLimitOverride,
  serverMode,
  component,
  loadingRef,
  loadData,
  setOverLimit,
  slowCountRef,
  limitOverride,
}: UseTableLimitsOptions) {
  /*
   * "Load more": the limit is raised by the configured factor and the data is reloaded. Deliberately one
   * step and not "everything" - a tile that pulls six-figure row counts into the browser unasked would be
   * the next trap.
   */
  const nextLoadStep = useMemo(
    () => (loadState.truncated ? nextLimit(loadState.limit) : null),
    [loadState.truncated, loadState.limit]
  );

  /**
   * The figure in the caption and whether it is exact or a lower bound: in browser filtering the loaded rows
   * (`loadState.truncated` tells whether that hit the load limit), server-side the total. Only an exact figure is shown
   * as a plain number.
   */
  const serverCount = useMemo(() => {
    if (!serverState.active) {
      return { value: rowData.length, lowerBound: false };
    }
    if (serverTotal !== null) {
      return { value: serverTotal, lowerBound: serverState.totalCapped };
    }
    return {
      value: serverPage * serverPageSize + rowData.length,
      lowerBound: serverState.hasNextPage
    };
  }, [serverState.active, serverState.hasNextPage, serverState.totalCapped, serverTotal, serverPage, serverPageSize,
      rowData.length]);
  const loadMore = useCallback(() => {
    const target = nextLimit(loadState.limit);
    if (target !== null) setLimitOverride(target);
  }, [loadState.limit]);

  /**
   * "Show all rows" - the offer that replaces "load more" wherever the tile can actually deliver it. A tile
   * above its limit that is able to work server-side has a better answer than another load step: the server
   * filters, sorts and pages the WHOLE set, so what comes back is the result rather than a larger slice of
   * it.
   */
  const serverPossible = serverMode
    && !!(component as any).dataset
    && !component.properties?.queryName;
  const showAll = useCallback(() => {
    if (!loadingRef.current) void loadData();
  }, [loadData]);

  // When the data source or the query changes, the raised limit no longer applies - otherwise an earlier
  // click would silently keep pulling on a completely different query. The same goes for both measurements
  // taken on the old query: whether it was above the limit, and whether counting it was too expensive.
  useEffect(() => {
    setLimitOverride(null);
    setOverLimit(false);
    slowCountRef.current = null;
  }, [component.dataSource, (component as any).dataset, component.properties?.query]);

  // A separate effect for loading more: the big load effect above only fires
  // when the data source changes, it does not notice a merely raised limit.
  const appliedLimitRef = useRef<number | null>(null);
  useEffect(() => {
    if (limitOverride === null) {
      appliedLimitRef.current = null;
      return;
    }
    if (appliedLimitRef.current === limitOverride) return;
    appliedLimitRef.current = limitOverride;
    if (!loadingRef.current) void loadData();
  }, [limitOverride, loadData]);

  return {
    serverCount,
    nextLoadStep,
    loadMore,
    serverPossible,
    showAll,
  };
}
