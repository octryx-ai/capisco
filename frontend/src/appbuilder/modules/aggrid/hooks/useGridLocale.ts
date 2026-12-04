import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { ColumnState, GridApi, GridState } from 'ag-grid-community';
import { agGridLanguage } from '../shared/agGridLocale';

/** AG Grid 34 reads localeText only during creation, including cached filters.
 * Recreate that child, not the data-owning table, and carry its public state.
 */
export function useGridLocale(language: string, grid: RefObject<{ api?: GridApi } | null>) {
  const targetLanguage = agGridLanguage(language);
  const [mount, setMount] = useState<{ language: string; key: number; initialState?: GridState }>(
    () => ({ language: targetLanguage, key: 0 })
  );
  const currentMount = useRef(mount);
  const restoring = useRef(false);
  const savedColumns = useRef<ColumnState[]>([]);
  const liveApi = useRef<GridApi>();
  const completionTimer = useRef<ReturnType<typeof setTimeout>>();
  const [readyRevision, setReadyRevision] = useState(0);

  useLayoutEffect(() => {
    if (currentMount.current.language === targetLanguage) return;
    const api = grid.current?.api;
    // Rapid consecutive switches must not snapshot an unfinished replacement.
    const state = restoring.current ? currentMount.current.initialState
      : api && !api.isDestroyed() ? api.getState() : undefined;
    if (!restoring.current && api && !api.isDestroyed()) {
      savedColumns.current = JSON.parse(JSON.stringify(api.getColumnState()));
    }
    const next = { language: targetLanguage, key: currentMount.current.key + 1,
      initialState: state ? JSON.parse(JSON.stringify(state)) as GridState : undefined };
    restoring.current = true;
    clearTimeout(completionTimer.current);
    currentMount.current = next;
    setMount(next);
  }, [targetLanguage, grid]);

  useLayoutEffect(() => () => clearTimeout(completionTimer.current), []);

  const ignoreEvent = useCallback((api?: GridApi) => restoring.current
    || !!api?.isDestroyed() || (!!api && !!liveApi.current && api !== liveApi.current), []);

  const finish = useCallback((api: GridApi, afterRestore: () => void) => {
    if (!restoring.current || api !== liveApi.current || api.isDestroyed()) return;
    const generation = currentMount.current.key;
    clearTimeout(completionTimer.current);
    // AG Grid dispatches initialization filter/selection events asynchronously.
    // Drain them before allowing application handlers to announce changes.
    completionTimer.current = setTimeout(() => {
      if (currentMount.current.key !== generation || api !== liveApi.current || api.isDestroyed()) return;
      restoring.current = false;
      setReadyRevision(before => before + 1);
      afterRestore();
    }, 0);
  }, []);

  const onReady = useCallback((api: GridApi, afterRestore: () => void) => {
    if (mount.key !== currentMount.current.key || api.isDestroyed()) return true;
    liveApi.current = api;
    const wasRestoring = restoring.current;
    // Empty results need not dispatch firstDataRendered. Row-count/filter/
    // selection initialization is already complete when gridReady arrives.
    if (wasRestoring && api.getDisplayedRowCount() === 0) finish(api, afterRestore);
    return wasRestoring;
  }, [finish, mount.key]);

  return { ...mount, readyRevision, restoring, savedColumns, ignoreEvent, onReady, onDataRendered: finish };
}
