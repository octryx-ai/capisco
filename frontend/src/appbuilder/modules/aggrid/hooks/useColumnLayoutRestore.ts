import {useCallback, useEffect, useRef, useState} from 'react';
import type {ColDef, GridApi} from 'ag-grid-community';
import type {ColumnConfig} from '../shared/types';
import {columnLayoutState} from '../shared/columnAudience';
import {getCurrentUserRoles} from '../../../utils/textResolve';

/** Restore once per actual layout/policy revision, never on a label refresh. */
export function useColumnLayoutRestore({layout, columnDefs, configs, editMode}: {
  layout: any; columnDefs: ColDef[]; configs: Record<string, ColumnConfig>; editMode: boolean;
}) {
  const [api, setApi] = useState<GridApi | null>(null);
  const restoring = useRef(false);
  const drainTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {if (drainTimer.current) clearTimeout(drainTimer.current);}, []);
  const applied = useRef<{api: GridApi; signature: string} | null>(null);
  const signature = JSON.stringify([layout, columnDefs.map(d => d.colId || d.field), configs, getCurrentUserRoles()]);
  const currentSignature = useRef(signature); currentSignature.current = signature;
  const hasSavedWidths = useRef(false); hasSavedWidths.current = !!layout && Object.keys(layout.columnWidths || {}).length > 0;
  const onReady = useCallback((readyApi: GridApi, preservedLocaleState = false) => {
    // The locale lifecycle restores the live snapshot, including unsaved sizes.
    if (preservedLocaleState) applied.current = {api:readyApi, signature:currentSignature.current};
    setApi(readyApi);
  }, []);
  useEffect(() => {
    if (!api || api.isDestroyed?.() || editMode || !layout || !columnDefs.length) return;
    if (applied.current?.api === api && applied.current.signature === signature) return;
    const timer = setTimeout(() => {
      if (api.isDestroyed?.()) return;
      if (drainTimer.current) clearTimeout(drainTimer.current);
      restoring.current = true;
      try {
        api.applyColumnState({state:columnLayoutState(layout, columnDefs, configs), applyOrder:true});
        applied.current = {api, signature};
      } finally {
        // AG Grid dispatches its public column events asynchronously.
        drainTimer.current = setTimeout(() => {restoring.current = false; drainTimer.current = null;}, 0);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [api, signature, editMode, layout, columnDefs, configs]);
  return {onReady, restoring, hasSavedWidths};
}
