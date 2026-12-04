import type { TFunction } from 'i18next';
import type { ContainerComponent } from '../../../types/component';
import React from 'react';
import { ColDef } from 'ag-grid-community';
import { TableHeader } from './TableHeader';
import { substituteVarsInTitle, resolveI18n } from '../../../utils/textResolve';
import i18next from 'i18next';
import { RowLimitNotice } from './RowLimitNotice';
import { ServerPagination } from './ServerPagination';
import { ServerFilterNotice } from './ServerFilterNotice';

interface TableToolbarProps {
  component: ContainerComponent;
  t: TFunction<'translation', undefined>;
  serverCount: { value: number; lowerBound: boolean };
  loadState: { truncated: boolean; limit: number | null };
  serverState: import('../hooks/useTableData').ServerState;
  columnDefs: ColDef<any, any>[];
  loading: boolean;
  error: string;
  loadData: (options?: { reuseNamedSnapshot?: boolean }) => Promise<void>;
  exportToCsv: () => void;
  editMode: boolean;
  chooserIds: string[];
  handleColumnSettings: () => void;
  onCopyComponent: (component: ContainerComponent, containerId: string) => void;
  onDeleteComponent: (componentId: string, containerId: string) => void;
  onOpenSettings: (component: ContainerComponent, containerId: string) => void;
  serverPage: number;
  serverPageSize: number;
  serverTotal: number;
  rowData: any[];
  setServerPage: React.Dispatch<React.SetStateAction<number>>;
  containerId: string;
  visibleRows: number;
  browserFilterActive: boolean;
  nextLoadStep: number;
  loadMore: () => void;
  serverPossible: boolean;
  showAll: () => void;
  serverMode: boolean;
  selectedRowData: Record<string, unknown> | null;
}

export function TableToolbar({
  component,
  t,
  serverCount,
  loadState,
  serverState,
  columnDefs,
  loading,
  error,
  loadData,
  exportToCsv,
  editMode,
  chooserIds,
  handleColumnSettings,
  onCopyComponent,
  onDeleteComponent,
  onOpenSettings,
  serverPage,
  serverPageSize,
  serverTotal,
  rowData,
  setServerPage,
  containerId,
  visibleRows,
  browserFilterActive,
  nextLoadStep,
  loadMore,
  serverPossible,
  showAll,
  serverMode,
  selectedRowData
}: TableToolbarProps) {
  return (
    <>
      <TableHeader
        title={
          substituteVarsInTitle(resolveI18n(component.content, i18next.t.bind(i18next) as any), (window as any).capiscoSelectedRow) ||
          t('palette.type.aggrid', { defaultValue: 'AG Grid table' })
        }
        /*
         * Server-side the loaded count is only the page size - the result is the total from the COUNT
         * query. Where that count was skipped because it costs too much, the page size must NOT stand in
         * for it: "25 rows" under a set of 109 000 is precisely the claim this whole mechanism exists to
         * prevent.
         */
        rowCount={serverCount.value}
        truncated={serverCount.lowerBound || loadState.truncated}
        serverMode={serverState.active}
        columnCount={columnDefs.filter(column => column.field && !column.hide).length}
        loading={loading}
        error={error}
        onRefresh={loadData}
        onExportCsv={exportToCsv}
        onColumnSettings={!editMode && chooserIds.length ? handleColumnSettings : undefined}
        onCopyComponent={onCopyComponent}
        onDeleteComponent={onDeleteComponent}
        onOpenSettings={onOpenSettings}
        pagination={
          serverState.active ? (
            <ServerPagination
              inline
              page={serverPage}
              pageSize={serverPageSize}
              total={serverTotal}
              rowsOnPage={rowData.length}
              hasNextPage={serverState.hasNextPage}
              countSkipped={serverState.countSkipped}
              totalCapped={serverState.totalCapped}
              countPending={serverState.countPending}
              loading={loading}
              onPage={setServerPage}
            />
          ) : undefined
        }
        component={component}
        containerId={containerId}
      />

      {/* Only an excerpt loaded? Then the tile says so instead of presenting the subset as the result. */}
      {loadState.truncated && !loading && !error && (
        <RowLimitNotice
          loaded={rowData.length}
          visible={visibleRows ?? rowData.length}
          isFiltered={browserFilterActive}
          nextLimit={nextLoadStep}
          loading={loading}
          onLoadMore={loadMore}
          onShowAll={serverPossible ? showAll : undefined}
        />
      )}

      {/* Configured server-side, but not possible for this run? Then it says so. */}
      {serverMode && serverState.reason !== null && !loading && !error && (
        <ServerFilterNotice reason={serverState.reason} openColumns={serverState.openColumns} />
      )}
      {/* Optionally display selected row info for debugging */}
      {selectedRowData && component.properties?.showSelectedRowInfo === 'true' && (
        <div
          style={{
            padding: '8px',
            backgroundColor: 'var(--cs-accent-soft)',
            borderLeft: '1px solid color-mix(in srgb, var(--cs-accent) 38%, var(--apb-surface))',
            borderRight: '1px solid color-mix(in srgb, var(--cs-accent) 38%, var(--apb-surface))',
            fontSize: '12px',
            color: 'var(--cs-accent)'
          }}
        >
          <strong>{t('table.selectedRow', { defaultValue: 'Selected row:' })}</strong>{' '}
          {t('table.fieldCount', { defaultValue: '{{n}} fields', n: Object.keys(selectedRowData).length })}
        </div>
      )}
    </>
  );
}
