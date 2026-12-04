/**
 * The page's cross-widget row selection, kept in window globals (capiscoSelectedRow etc.) so any tile can read it.
 * It belongs to the page: entering or leaving a page clears it, so tiles never show the previous page's selection.
 */
export const clearSelection = (): void => {
  if (typeof window === 'undefined') return;
  const w = window as any;
  const hadSelection = !!w.capiscoSelectedRow;
  w.capiscoSelectedRow = null;
  w.capiscoSelectedRows = [];
  w.capiscoSelectedRowOwner = undefined;
  w.capiscoSelectionPageId = undefined;
  // Tiles that are already mounted have to get rid of the rows of the old
  // selection. With no selection there was nothing to report - and then no
  // event either, which would reload a whole page for nothing.
  if (hadSelection && typeof document !== 'undefined') {
    document.dispatchEvent(new CustomEvent('row-selected', {
      detail: { data: null, componentId: null }
    }));
  }
};

/**
 * The same record with the same values? Compared by JSON, since reloaded grids deliver new objects for unchanged rows.
 */
export const sameRecord = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) || Array.isArray(b)) return false;
  try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
};

/**
 * Announces the row a grid selected (click, keyboard, checkbox or restore) as the page selection, skipped when this
 * tile's row is already selected, and returns whether it was announced. Clearing is clearSelection()'s job.
 */
export const announceSelection = (rows: any, componentId: string): boolean => {
  if (typeof window === 'undefined') return false;
  const list: any[] = Array.isArray(rows) ? rows : rows ? [rows] : [];
  if (list.length === 0) return false;

  const w = window as any;
  // The page's current row stays leading while still selected here, so Ctrl+click does not move detail tiles.
  // A reloaded grid's fresh object with the same values counts as that row.
  const owned = w.capiscoSelectedRowOwner === componentId;
  const current = w.capiscoSelectedRow;
  const leading = owned ? (list.includes(current) ? current : list.find(item => sameRecord(item, current))) : undefined;
  const row = leading ?? list[0];
  if (!row) return false;

  // Same owner, same values: nothing the tiles could show differently, so no
  // event - otherwise every reload of the list would rerun the detail queries.
  const known = owned && (current === row || sameRecord(current, row));
  w.capiscoSelectedRow = row;
  w.capiscoSelectedRows = list;
  w.capiscoSelectedRowOwner = componentId;
  w.capiscoSelectionPageId = w.appBuilderPageId;
  if (typeof document === 'undefined') return false;
  // Selection feedback needs membership changes even when detail widgets keep the leading row.
  document.dispatchEvent(new CustomEvent('assistant-context-changed'));
  if (known) return false;

  document.dispatchEvent(new CustomEvent('row-selected', {
    detail: { data: row, componentId }
  }));
  return true;
};

/**
 * Event announcing that filter values are being cleared, so filter bars return to their defaults.
 * Needed because React reuses a same-id bar across pages, which would otherwise keep the previous page's selection.
 */
export const FILTERS_RESET = 'appbuilder-filters-reset';

/**
 * The filter bar's values. They hang on `window` just the same and leaked from
 * page to page just the same: a page without a bar of its own would otherwise
 * inherit the selection of the last one visited.
 */
export const clearFilters = (): void => {
  if (typeof window === 'undefined') return;
  (window as any).appBuilderPageFilters = {};
  if (typeof document !== 'undefined') {
    document.dispatchEvent(new CustomEvent(FILTERS_RESET));
  }
};
