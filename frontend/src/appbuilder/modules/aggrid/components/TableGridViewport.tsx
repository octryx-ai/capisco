import type { PageQueryHandle } from '../../../hooks/usePageData';
import type { useGridLocale } from '../hooks/useGridLocale';
import type { createGridTheme } from '../shared/gridTheme';
import type { ContainerComponent } from '../../../types/component';
import React from 'react';
import { AgGridReact } from 'ag-grid-react';
import { GridReadyEvent, ColDef, FilterChangedEvent } from 'ag-grid-community';
import { FilterTag } from '../shared/types';
import NoRows from './NoRows';
import type { ValuesFilterContext } from './ValuesFilter';
import { getAgGridLocaleText } from '../shared/agGridLocale';
import type { ServerState } from '../hooks/useTableData';

interface TableGridViewportProps {
  gridWrapperRef: React.MutableRefObject<HTMLDivElement>;
  flowGridHeight: number;
  component: ContainerComponent;
  viewportGridHeight: number;
  adaptiveHeight: number;
  maxHeight: number;
  rowData: any[];
  menuAnchorRef: React.MutableRefObject<HTMLSpanElement>;
  gridLocale: ReturnType<typeof useGridLocale>;
  gridTheme: ReturnType<typeof createGridTheme>;
  loadState: { truncated: boolean; limit: number | null };
  loading: boolean;
  pageQuery: PageQueryHandle;
  error: string;
  activeFilters: FilterTag[];
  handleClearAllFilters: () => void;
  gridRef: React.MutableRefObject<AgGridReact<any>>;
  gridComponents: NonNullable<React.ComponentProps<typeof AgGridReact>['components']>;
  gridContext: ValuesFilterContext;
  gridColumnDefs: ColDef<any, any>[];
  defaultColumnDefinition: ColDef<any, any>;
  alwaysPassFilter: () => boolean;
  onGridReady: (params: GridReadyEvent) => void;
  keepPageSelection: (api: any) => boolean;
  restoreSelectionParam: (api: any) => void;
  onFilterChanged: (event: FilterChangedEvent) => void;
  onRowClicked: (event: any) => void;
  onCellClickedSelect: (event: any) => void;
  onRowSelected: (event: any) => void;
  serverState: ServerState;
  pageSizes: number[];
  markLayoutDirty: (event?: any) => void;
  onSortChanged: (event: any) => void;
}

/** The grid height in px for the configured heightMode; 'content' fits the rows (plus header and pager) up to maxHeight. */
export function gridHeightFor(
  properties: Record<string, any> | undefined,
  sizes: { viewportGridHeight: number; adaptiveHeight: number; maxHeight: number; rows: number }
): number {
  const { viewportGridHeight, adaptiveHeight, maxHeight, rows } = sizes;
  const mode = properties?.heightMode;
  if (mode === 'viewport') return Math.min(viewportGridHeight, adaptiveHeight);
  if (mode === 'adaptive') return adaptiveHeight;
  if (mode !== 'content') return maxHeight;
  const rowHeight = Number(properties?.rowHeight) || 40;
  const headerHeight = Number(properties?.headerHeight) || 40;
  const pager = properties?.pagination === 'true' || properties?.pagination === true ? 48 : 0;
  return Math.min(maxHeight, Math.max(rows === 0 ? 172 : 100, (rows || 1) * rowHeight + headerHeight + 20 + pager));
}

export function TableGridViewport({
  gridWrapperRef,
  flowGridHeight,
  component,
  viewportGridHeight,
  adaptiveHeight,
  maxHeight,
  rowData,
  menuAnchorRef,
  gridLocale,
  gridTheme,
  loadState,
  loading,
  pageQuery,
  error,
  activeFilters,
  handleClearAllFilters,
  gridRef,
  gridComponents,
  gridContext,
  gridColumnDefs,
  defaultColumnDefinition,
  alwaysPassFilter,
  onGridReady,
  keepPageSelection,
  restoreSelectionParam,
  onFilterChanged,
  onRowClicked,
  onCellClickedSelect,
  onRowSelected,
  serverState,
  pageSizes,
  markLayoutDirty,
  onSortChanged
}: TableGridViewportProps) {
  return (
    <div
      ref={gridWrapperRef}
      style={{
        height:
          flowGridHeight !== null
            ? `${flowGridHeight}px`
            : `min(${gridHeightFor(component.properties, { viewportGridHeight, adaptiveHeight, maxHeight, rows: rowData.length })}px, ` +
              `var(--apb-grid-max-height, ${maxHeight}px))`,
        width: '100%'
      }}
    >
      {/* Invisible anchor for placing the column menu */}
      <span ref={menuAnchorRef} style={{ position: 'absolute', top: 0, right: 0, width: 1, height: 1, overflow: 'hidden' }} />
      <AgGridReact
        key={gridLocale.key}
        initialState={gridLocale.initialState}
        theme={gridTheme}
        localeText={getAgGridLocaleText(gridLocale.language, loadState.truncated)}
        loading={loading}
        suppressNoRowsOverlay={Boolean(pageQuery.error || error)}
        /*
         * An empty table says why it is empty. AG Grid's own answer is "No Rows To Show" - what the reader
         * can already see, and neither the reason nor the way out.
         */
        noRowsOverlayComponent={NoRows}
        noRowsOverlayComponentParams={{
          needsInput: pageQuery.needsInput,
          filtered: activeFilters.length > 0,
          onClearFilters: activeFilters.length > 0 ? handleClearAllFilters : undefined
        }}
        ref={gridRef}
        components={gridComponents}
        context={gridContext}
        /*
         * No property-name check. Our column definitions carry userProvidedParams (and the grid used to
         * get the long-removed frameworkComponents), and for every unknown name AG Grid computes "did you
         * mean" suggestions by Levenshtein distance against all of its option names - on every column
         * update, for every column.
         */
        suppressPropertyNamesCheck={true}
        rowData={rowData}
        columnDefs={gridColumnDefs}
        /* Browser tooltips show line breaks (lists in multi-value cells) */
        enableBrowserTooltips={true}
        defaultColDef={defaultColumnDefinition}
        alwaysPassFilter={alwaysPassFilter}
        suppressBrowserResizeObserver={true}
        onGridReady={onGridReady}
        onNewColumnsLoaded={event => {
          if (!event.api.isDestroyed()) event.api.refreshCells({ force: true });
        }}
        onFirstDataRendered={event => {
          try {
            performance.mark(`grid:${component.id}:first-rendered`);
          } catch {
            /* no Performance API */
          }
          if (!gridLocale.ignoreEvent(event.api)) {
            keepPageSelection(event.api);
            restoreSelectionParam(event.api);
          }
          gridLocale.onDataRendered(event.api, () => onFilterChanged({ api: event.api } as FilterChangedEvent));
        }}
        onRowDataUpdated={event => {
          if (!gridLocale.ignoreEvent(event.api)) {
            keepPageSelection(event.api);
            restoreSelectionParam(event.api);
          }
        }}
        onFilterChanged={onFilterChanged}
        // Add the row click event handler
        onRowClicked={onRowClicked}
        onCellClicked={onCellClickedSelect}
        // Add row selection event handler
        onRowSelected={onRowSelected}
        animateRows={component.properties?.animateRows !== 'false'}
        /* Server-side the tile pages by itself: the grid holds only ONE
            page, so its own pager does not know the total set at all and
            would write "1 to 25 of 25" under a result of thousands of rows. */
        pagination={!serverState.active && component.properties?.pagination !== 'false'}
        {...(pageSizes?.length ? { paginationPageSizeSelector: pageSizes } : {})}
        paginationPageSize={component.properties?.pageSize ? parseInt(component.properties.pageSize) : 10}
        paginationAutoPageSize={!serverState.active && component.properties?.paginationAutoPageSize === 'true'}
        rowHeight={component.properties?.rowHeight ? parseInt(component.properties.rowHeight) : 40}
        headerHeight={component.properties?.headerHeight ? parseInt(component.properties.headerHeight) : 40}
        rowSelection={component.properties?.rowSelectionMode === 'single' ? 'single' : 'multiple'}
        suppressRowClickSelection={component.properties?.suppressRowClickSelection === 'true'}
        suppressMovableColumns={component.properties?.enableColumnMove === 'false'}
        domLayout={
          component.properties?.domLayout === 'normal' || component.properties?.domLayout === 'autoHeight' || component.properties?.domLayout === 'print'
            ? component.properties.domLayout
            : 'normal'
        }
        // Mark as dirty when layout changes (shows save button for custom tabs)
        onColumnMoved={markLayoutDirty}
        onColumnResized={markLayoutDirty}
        onColumnVisible={markLayoutDirty}
        onColumnPinned={markLayoutDirty}
        onSortChanged={onSortChanged}
      />
    </div>
  );
}
