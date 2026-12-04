import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { FilterTranslation } from '../utils/filterModel';
import { detectColumnDataTypes } from '../shared/gridColumnDefinitions';
import { wrapForCount } from './tablePageSql';
import { NO_SERVER_STATE, ServerPaginationParams } from './tableDataRequest';
import { readTotal, TableDataResponse } from './tableDataResponse';

interface CountTableRowsProps {
  isCurrent: () => boolean;
  sp: ServerPaginationParams;
  setMarker: string;
  runSql: (sql: string, limit?: number, parameter?: unknown[], timeoutMs?: number) => Promise<TableDataResponse>;
  base: string;
  translation: FilterTranslation;
  cap: number;
  countedRef: MutableRefObject<{ marker: string; total: number | null; capped: boolean; skipped: boolean; }>;
  imBrowser: () => Promise<TableDataResponse>;
  setRowData: Dispatch<SetStateAction<any[]>>;
  onColumnsLoaded: (names: string[]) => void;
  setColumnDataTypes: Dispatch<SetStateAction<Record<string, string>>>;
  setError: (value: string | null) => void;
}

export async function countTableRows({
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
  setError,
}: CountTableRowsProps) {
  const stillCurrent = () => isCurrent() && sp.lastBaseQueryRef.current === setMarker;
  const startedAt = Date.now();
  let countRows: { rows: any[] } | null = null;
  try {
    countRows = await runSql(
      wrapForCount(base, translation.sql, cap), undefined, translation.parameter, sp.countBudgetMs);
  } catch {
    if (!stillCurrent()) return;
    // Over the budget (the server cancelled it) or failed: the
    // page stands, only the figure is missing - and stays
    // missing for this query, no point asking again.
    sp.slowCountRef.current = base;
  }
  if (!stillCurrent()) return;
  // Measured, not guessed, and measured on the query that is
  // actually running - the same query can be cheap on one
  // installation's data and ruinous on another's.
  if (countRows && Date.now() - startedAt > sp.countBudgetMs) {
    sp.slowCountRef.current = base;
  }
  if (!stillCurrent()) return;
  if (countRows === null) {
    countedRef.current = { marker: setMarker, total: null, capped: false, skipped: true };
    sp.setTotal(null);
    sp.setServerState(prev => ({ ...prev, countPending: false, countSkipped: true }));
    return;
  }
  // Exactly ONE row may come back from the COUNT. If several do, the server merged the results
  // of multiple data sources in Java - there no common WHERE applies, and LIMIT/OFFSET acted
  // per source.
  if (countRows.rows.length !== 1) {
    countedRef.current = null;
    sp.setServerState({ ...NO_SERVER_STATE, reason: 'multiSource' });
    sp.setTotal(null);
    sp.lastBaseQueryRef.current = null;
    try {
      const fallback = await imBrowser();
      if (!isCurrent()) return;
      setRowData(fallback.rows);
      if (fallback.columns !== undefined) onColumnsLoaded?.(fallback.columns);
      if (fallback.rows.length > 0) setColumnDataTypes(detectColumnDataTypes(fallback.rows));
    } catch (error) {
      if (!isCurrent()) return;
      setError(error instanceof Error ? error.message : String(error));
    }
    return;
  }
  const counted = readTotal(countRows.rows);
  const capped = cap !== null && counted !== null && counted > cap;
  const total = capped ? cap : counted;
  countedRef.current = { marker: setMarker, total, capped, skipped: false };
  sp.setTotal(total);
  sp.setServerState(prev => ({ ...prev, countPending: false, countSkipped: false, totalCapped: capped }));
}
