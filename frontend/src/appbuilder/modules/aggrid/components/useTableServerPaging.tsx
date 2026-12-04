import type { ContainerComponent } from '../../../types/component';
import { useState, useCallback, useRef, useMemo } from 'react';
import type { ServerState } from '../hooks/useTableData';
import type { SortStep } from '../utils/filterModel';
import { readServerMode, serverSideNow, countBudgetMs, countCap, readCountMode } from '../utils/serverMode';

interface UseTableServerPagingOptions {
  component: ContainerComponent;
}

export function useTableServerPaging({
  component,
}: UseTableServerPagingOptions) {
  /*
   * Server-side filtering, sorting and paging. The default is neither on nor off but AUTOMATIC, and the
   * reason is a measurement rather than a preference.
   */
  const serverSetting = readServerMode(component.properties?.serverPagination);
  const [overLimit, setOverLimit] = useState(false);
  const serverMode = serverSideNow(serverSetting, overLimit);
  const [serverPage, setServerPage] = useState(0);
  const [serverTotal, setServerTotal] = useState<number | null>(null);
  const [serverSort, setServerSort] = useState<SortStep[]>([]);
  const [serverFilterModel, setServerFilterModel] = useState<Record<string, any> | null>(null);
  const [serverState, setServerState] = useState<ServerState>({
    active: false,
    openColumns: [],
    reason: null,
    countSkipped: false,
    hasNextPage: false,
    totalCapped: false,
    countPending: false
  });
  const lastBaseQueryRef = useRef<string | null>(null);
  const slowCountRef = useRef<string | null>(null);
  const countBudget = useMemo(() => countBudgetMs(undefined, component.properties?.countBudgetMs),
    [component.properties?.countBudgetMs]);
  const countMode = readCountMode(component.properties?.countMode);
  const countLimit = useMemo(() => countCap(component.properties?.countCap), [component.properties?.countCap]);
  // The same setting AG Grid's own pager uses - a second page size would
  // only be a trap.
  const serverPageSize = parseInt(component.properties?.pageSize || '10', 10) || 10;

  /*
   * Whether the DISPLAYED rows were filtered server-side has to reach AG Grid
   * without the detour of a re-render: the two hooks below (alwaysPassFilter,
   * comparator) are called from inside the grid. Hence a ref - the functions
   * themselves stay unchanged and the grid does not rebuild on every load.
   */
  const serverActiveRef = useRef(false);
  serverActiveRef.current = serverState.active;

  /** As long as the server did the filtering, AG Grid must NOT filter a second time. This is not polish. */
  const alwaysPassFilter = useCallback(() => serverActiveRef.current, []);

  /**
   * And for the same reason, do not sort a second time either. The server ordered the WHOLE set and cut out
   * the matching page.
   */
  const columnComparison = useCallback((a: any, b: any) => {
    if (serverActiveRef.current) return 0;
    const aMissing = a === null || a === undefined;
    const bMissing = b === null || b === undefined;
    if (aMissing && bMissing) return 0;
    if (aMissing) return -1;
    if (bMissing) return 1;
    return a > b ? 1 : a < b ? -1 : 0;
  }, []);

  return {
    columnComparison,
    serverState,
    setOverLimit,
    serverMode,
    serverPage,
    serverPageSize,
    serverSort,
    serverFilterModel,
    setServerTotal,
    setServerPage,
    setServerState,
    lastBaseQueryRef,
    countBudget,
    slowCountRef,
    countMode,
    countLimit,
    serverTotal,
    setServerFilterModel,
    setServerSort,
    alwaysPassFilter,
  };
}
