import type { useGridLocale } from '../hooks/useGridLocale';
import type { TFunc } from '../../../../utils/translateFunction';
import type { ContainerComponent } from '../../../types/component';
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import { FilterTag } from '../shared/types';
import { useViewportGridHeight } from '../hooks/useViewportGridHeight';
import { useFlowGridHeight } from '../../../components/canvas/flowSizing';
import { announceSelection, sameRecord } from '../../../utils/selection';
import { setPageParam, PAGE_PARAM_NAME } from '../../../utils/pageParams';
import { getPageParams } from '../../../utils/textResolve';
import { parseRowActions, rowActionsColumn, type RowActionHandler } from './RowActions';
import { openDrawer } from '../../../utils/drawerContext';
import { onlyRowToSelect } from './autoSelectRow';

interface UseTableRowSelectionOptions {
  component: ContainerComponent;
  editMode: boolean;
  t: TFunc;
  columnDefs: ColDef<any, any>[];
  gridLocale: ReturnType<typeof useGridLocale>;
  gridRef: React.MutableRefObject<AgGridReact<any>>;
  rowData: any[];
  activeFilters: FilterTag[];
  gridWrapperRef: React.MutableRefObject<HTMLDivElement>;
  maxHeight: number;
}

export function useTableRowSelection({
  component,
  editMode,
  t,
  columnDefs,
  gridLocale,
  gridRef,
  rowData,
  activeFilters,
  gridWrapperRef,
  maxHeight
}: UseTableRowSelectionOptions) {
  // Add state to store the selected row data
  const [selectedRowData, setSelectedRowData] = useState<any | null>(null);

  // Optional: the selected row's value becomes a page parameter
  // (${param.<name>} in other queries; kept in the URL, restored on reload).
  const selectionParam = String(component.properties?.selectionParam || '').trim();
  const selectionParamField = String(component.properties?.selectionParamField || '').trim() || selectionParam;
  const writeSelectionParam = useCallback(
    (row: any) => {
      if (editMode || !selectionParam || !PAGE_PARAM_NAME.test(selectionParam) || !row) return;
      if (!Object.prototype.hasOwnProperty.call(row, selectionParamField)) return;
      setPageParam(selectionParam, row[selectionParamField]);
    },
    [editMode, selectionParam, selectionParamField]
  );
  // autoSelectSingleRow: a grid that shows exactly one row selects it, so forms and links bound to it work at once
  const autoSelect = !editMode && ['true', true].includes(component.properties?.autoSelectSingleRow);
  const restoreSelectionParam = useCallback(
    (api: any) => {
      if (editMode || !api || api.isDestroyed?.()) return;
      const wanted = selectionParam ? getPageParams()[selectionParam] : '';
      if (wanted && !api.getSelectedNodes?.().some((n: any) => String(n.data?.[selectionParamField]) === wanted)) {
        api.forEachNode?.((node: any) => {
          if (node.data && String(node.data[selectionParamField]) === wanted) node.setSelected(true, true);
        });
      }
      onlyRowToSelect(api, autoSelect)?.setSelected(true, true);
    },
    [editMode, selectionParam, selectionParamField, autoSelect]
  );

  /*
   * New rows (a rerun of the grid's query, e.g. after a refresh) are new AG Grid nodes: AG Grid drops the
   * selection and reports every old node as deselected. The page selection this grid owns must survive that
   * when the record is still in the list - otherwise a reload that merely repeats the rows clears the
   * selection a row action or click has just made, and every tile and form bound to it ("${field}",
   * context.selection) goes empty.
   */
  const keepPageSelection = useCallback(
    (api: any): boolean => {
      if (editMode || !api || api.isDestroyed?.()) return false;
      const w = window as any;
      const current = w.capiscoSelectedRow;
      if (!current || w.capiscoSelectedRowOwner !== component.id) return false;
      if ((api.getSelectedNodes?.() || []).length > 0) return true;
      const byParam = selectionParamField && Object.prototype.hasOwnProperty.call(current, selectionParamField);
      let match: any = null;
      api.forEachNode?.((node: any) => {
        if (match || !node?.data) return;
        if (
          node.data === current ||
          (byParam ? String(node.data[selectionParamField]) === String(current[selectionParamField]) : sameRecord(node.data, current))
        )
          match = node;
      });
      if (!match || typeof match.setSelected !== 'function') return false;
      match.setSelected(true, true);
      return true;
    },
    [editMode, component.id, selectionParamField]
  );

  // Add row click handler function
  const onRowClicked = useCallback(
    (event: any) => {
      if (event.event?.target?.closest?.('a[href]')) return;
      const rowData = event.data;
      if (!rowData) return;
      setSelectedRowData(rowData);

      // The page's selection: written and announced in one place, so that the
      // highlighted row and the tiles cannot mean two different records.
      announceSelection(rowData, component.id);
      writeSelectionParam(rowData);

      // A tile may additionally be configured to send an event of its own. That
      // is an application event, not the page selection - it goes out as
      // configured, next to the selection.
      const eventName = component.properties?.rowClickEventName;
      if (eventName && eventName !== 'row-selected') {
        document.dispatchEvent(
          new CustomEvent(eventName, {
            detail: { data: rowData, componentId: component.id }
          })
        );
      }
    },
    [component.id, component.properties?.rowClickEventName, writeSelectionParam]
  );

  // Add state for selected rows
  const [selectedRows, setSelectedRows] = useState<any[]>([]);

  /**
   * Cell-click selection: depending on the configuration (e.g. without a
   * checkbox column) AG Grid's onRowClicked does not fire reliably. This
   * handler makes sure that the selection, the global variable and the action
   * buttons always see the same record.
   */
  const onCellClickedSelect = useCallback(
    (event: any) => {
      if (event.event?.target?.closest?.('a[href]')) return;
      const rowData = event?.data;
      if (!rowData) return;
      // With Ctrl/Cmd/Shift held down the existing selection is extended rather
      // than replaced - otherwise only ever one row could be selected.
      const extend = event?.additive === true;
      setSelectedRowData(rowData);
      // Announcing beats writing the globals by hand: the grid's own selection
      // event follows right after this and would otherwise send the tiles a
      // second reload for the same click. While extending a selection nothing is
      // announced here at all - the grid's event carries the whole list, and the
      // record the tiles are showing keeps its place.
      if (!extend) {
        setSelectedRows([rowData]);
        announceSelection(rowData, component.id);
        writeSelectionParam(rowData);
      }
      if (event.node && typeof event.node.setSelected === 'function') {
        event.node.setSelected(true, !extend);
      }
    },
    [component.id, writeSelectionParam]
  );

  /*
   * rowActions: buttons per row in a technical column pinned to the right. A click makes that row the page
   * selection exactly as a row click does (owner = this grid, so a workflow form with
   * context.selection.owner = this id sees it) and then opens the configured drawer with the row as data.
   */
  const rowActions = useMemo(() => parseRowActions(component.properties?.rowActions), [component.properties?.rowActions]);
  const rowActionHandler = useRef<RowActionHandler>(() => undefined);
  rowActionHandler.current = (action, node, row) => {
    if (editMode || !row) return;
    onCellClickedSelect({ data: row, node, additive: false });
    if (action.drawerId) openDrawer(action.drawerId, row);
  };
  const rowActionsHeader = t('table.rowActions', { defaultValue: 'Actions' });
  const gridColumnDefs = useMemo(
    () =>
      rowActions.length === 0
        ? columnDefs
        : [...columnDefs, rowActionsColumn(rowActions, (action, node, row) => rowActionHandler.current(action, node, row), editMode, rowActionsHeader)],
    [columnDefs, rowActions, editMode, rowActionsHeader]
  );

  // Handle row selection
  const onRowSelected = useCallback(
    (event: any) => {
      if (gridLocale.ignoreEvent(event?.api)) return;
      if (gridRef.current?.api) {
        const selectedNodes = gridRef.current.api.getSelectedNodes();
        const selectedData = selectedNodes.map(node => node.data);
        setSelectedRows(selectedData);

        if (selectedData.length > 0) {
          // Publishes the selected rows globally and announces the selection, also for keyboard and checkbox
          // selections, so dependent tiles follow. announceSelection stays quiet when the page already holds this row,
          // so a click reloads the tiles exactly once.
          announceSelection(selectedData, component.id);
          if (selectedData.length === 1) writeSelectionParam(selectedData[0]);

          const selectionEvent = new CustomEvent('rows-selected', {
            detail: {
              data: selectedData,
              componentId: component.id
            }
          });
          document.dispatchEvent(selectionEvent);
        } else {
          // An empty selection is not cleared globally at once: setSelected(row, true) first fires a deselect for the
          // old row. Clearing immediately would drop the new selection.
          const ownerId = component.id;
          setTimeout(() => {
            if (gridLocale.ignoreEvent(event?.api)) return;
            const api = gridRef.current?.api;
            if (api && api.getSelectedNodes().length > 0) return;
            if ((window as any).capiscoSelectedRowOwner !== ownerId) return;
            // Fresh rows of a reload that still contain the record: select it again instead of clearing.
            if (keepPageSelection(api)) return;
            (window as any).capiscoSelectedRow = null;
            (window as any).capiscoSelectedRows = [];
            (window as any).capiscoSelectedRowOwner = undefined;
            // Dependent widgets have to drop the rows of the old selection
            // (e.g. a detail grid after filtering) - otherwise they show data
            // for a record that is no longer selected at all.
            document.dispatchEvent(
              new CustomEvent('row-selected', {
                detail: { data: null, componentId: ownerId }
              })
            );
          }, 0);
        }
      }
    },
    [component.id, writeSelectionParam, gridLocale.ignoreEvent, keepPageSelection]
  );

  /**
   * Native click listener on the grid container.
   * AG Grid's React props (onRowClicked/onCellClicked) do not fire reliably
   * depending on the configuration - this listener makes row selection work
   * regardless of that.
   */

  const heightLayoutKey = JSON.stringify([
    rowData.length,
    activeFilters.length,
    component.properties?.showActionBar,
    component.properties?.pagination,
    component.properties?.showFilterPanel
  ]);
  const flowGridHeight = useFlowGridHeight(gridWrapperRef, heightLayoutKey);
  const viewportGridHeight = useViewportGridHeight(
    gridWrapperRef,
    flowGridHeight === null && component.properties?.heightMode === 'viewport',
    maxHeight,
    heightLayoutKey
  );
  useEffect(() => {
    const el = gridWrapperRef.current;
    if (!el) return;
    const handler = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target || target.closest('.ag-header') || target.closest('a[href]')) return;
      // The selection checkbox belongs to AG Grid. If we act on it here too,
      // we select the row first and AG Grid switches it off again right
      // afterwards - the click then appeared to do nothing, and selecting
      // several rows was impossible.
      if (target.closest('.ag-selection-checkbox') || target.closest('.ag-checkbox-input-wrapper')) return;
      const rowEl = target.closest('.ag-row') as HTMLElement | null;
      if (!rowEl) return;
      const idxAttr = rowEl.getAttribute('row-index');
      if (idxAttr === null) return;
      const api = gridRef.current?.api;
      if (!api) return;
      const node = api.getDisplayedRowAtIndex(parseInt(idxAttr, 10));
      if (node?.data) {
        onCellClickedSelect({
          data: node.data,
          node,
          additive: ev.ctrlKey || ev.metaKey || ev.shiftKey
        });
      }
    };
    // Capture phase: AG Grid stops the propagation of real clicks, so this
    // listener has to run BEFORE the grid's own handlers.
    el.addEventListener('click', handler, true);
    return () => el.removeEventListener('click', handler, true);
  }, [onCellClickedSelect]);

  return {
    selectedRows,
    selectedRowData,
    flowGridHeight,
    viewportGridHeight,
    gridColumnDefs,
    keepPageSelection,
    restoreSelectionParam,
    onRowClicked,
    onCellClickedSelect,
    onRowSelected
  };
}
