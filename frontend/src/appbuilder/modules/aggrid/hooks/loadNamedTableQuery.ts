import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { detectColumnDataTypes } from '../shared/gridColumnDefinitions';
import { useAppBuilderStore } from '../../../store';
import { readResultColumns } from './tableDataResponse';
import type { ComponentLike, LoadState } from './tableDataRequest';

interface LoadNamedTableQueryProps {
  queryName: any;
  component: ComponentLike & { dataset?: any; };
  setLoading: (value: boolean) => void;
  loadingRef: MutableRefObject<boolean>;
  setError: (value: string | null) => void;
  options: { reuseNamedSnapshot?: boolean; };
  isCurrent: () => boolean;
  setRowData: Dispatch<SetStateAction<any[]>>;
  onColumnsLoaded: (names: string[]) => void;
  setColumnDataTypes: Dispatch<SetStateAction<Record<string, string>>>;
  setLoadState: (stand: LoadState) => void;
  mounted: MutableRefObject<boolean>;
  requestRevision: MutableRefObject<number>;
  revision: number;
}

export async function loadNamedTableQuery({
  queryName,
  component,
  setLoading,
  loadingRef,
  setError,
  options,
  isCurrent,
  setRowData,
  onColumnsLoaded,
  setColumnDataTypes,
  setLoadState,
  mounted,
  requestRevision,
  revision,
}: LoadNamedTableQueryProps) {
  const store = useAppBuilderStore.getState();
  if (!store.pageQueries?.[queryName]) {
    // Definition not registered yet (the layer builds it while the page is
    // assembled). Keep existing rows instead of clearing them - otherwise
    // the grid flashes empty, or stays empty if registration arrives late.
    return;
  }
  {
    try {
      document.dispatchEvent(new CustomEvent('appbuilder-query-refresh',{detail:{componentId:component.id}}));
      setLoading(true);
      loadingRef.current = true;
      setError(null);
      // Mounting a grid in another section must not restart a completed
      // immutable page query after its short network cache has expired.
      // The query definition must opt into snapshot reuse; the central
      // runner still validates the SQL/context and owns all invalidation.
      const returned = options?.reuseNamedSnapshot && store.pageQueries[queryName].reuseOnSameSqlFilters
        ? await store.runPageQuery(queryName,{reuseSnapshot:true})
        : await store.runPageQuery(queryName);
      if (!isCurrent()) return;
      // After the run, read the state from the store - it is the truth,
      // even if parallel runs cancelled our own call.
      const stateData = useAppBuilderStore.getState().getQueryState?.(queryName)?.data;
      const rows = Array.isArray(stateData) && stateData.length > 0
        ? stateData
        : (Array.isArray(returned) ? returned : []);
      setRowData(rows);
      const names = readResultColumns(undefined, rows);
      if (names !== undefined) onColumnsLoaded?.(names);
      if (rows.length > 0) {
        setColumnDataTypes(detectColumnDataTypes(rows));
      }
      // Here the query definition sets the limit, not the tile - the layer
      // fetches the data. Whether it was truncated is recorded in the
      // query state.
      const stand = useAppBuilderStore.getState().getQueryState?.(queryName);
      const wasTruncated = stand?.truncated === true;
      setLoadState?.({
        truncated: wasTruncated,
        limit: stand?.limit ?? null
      });
      // Deliberately NOT reported as "above the limit": this tile could not act on it. The layer
      // fetches for all tiles of the page at once, so server-side working would have to sit there, not
      // here - and a tile that switched mode without being able to fetch its own page would only reload
      // the named query on every filter change.
      void wasTruncated;
      const qError = store.getQueryState?.(queryName)?.error;
      setError(qError ? String(qError) : null);
    } finally {
      if (mounted.current && requestRevision.current === revision) {
        setLoading(false);
        loadingRef.current = false;
      }
    }
    return;
  }
}
