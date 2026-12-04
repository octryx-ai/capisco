import type { usePagePresentation } from '../../../utils/usePagePresentation';
import type { TFunction } from 'i18next';
import type { ContainerComponent } from '../../../types/component';
import React, { useCallback } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import { ColumnConfig } from '../shared/types';
import { showToast } from '../../../utils/toast';
import { exportableColumnIds } from '../shared/columnAudience';
import type { ServerState } from '../hooks/useTableData';

interface UseTableCsvExportOptions {
  gridRef: React.MutableRefObject<AgGridReact<any>>;
  serverState: ServerState;
  serverTotal: number;
  rowData: any[];
  loadState: { truncated: boolean; limit: number | null };
  t: TFunction<'translation', undefined>;
  component: ContainerComponent;
  getColumnConfigs: () => Record<string, ColumnConfig>;
  columnDefs: ColDef<any, any>[];
  formatValue: (params: any) => string;
  presentation: ReturnType<typeof usePagePresentation>;
}

export function useTableCsvExport({
  gridRef,
  serverState,
  serverTotal,
  rowData,
  loadState,
  t,
  component,
  getColumnConfigs,
  columnDefs,
  formatValue,
  presentation
}: UseTableCsvExportOptions) {
  /**
   * CSV export. Four settings exist because otherwise the file does not arrive usable at the recipient: -
   * Columns: only the visible ones or all.
   */
  const exportToCsv = useCallback(() => {
    if (!gridRef.current || !gridRef.current.api) return;
    const api = gridRef.current.api;
    // A truncated table exports a truncated file - and later you cannot tell that from the file itself. So
    // it is said here, while the context is still available.
    const singlePage = serverState.active && (serverTotal !== null ? serverTotal > rowData.length : serverState.hasNextPage);
    if (loadState.truncated || singlePage) {
      showToast(
        singlePage
          ? t('table.exportOnePage', {
              defaultValue: 'The export contains only the current page ({{num}} of {{total}} rows).',
              num: rowData.length,
              total: serverTotal
            })
          : t('table.exportTruncated', {
              defaultValue: 'The export contains only the {{num}} loaded rows, not the full result.',
              num: rowData.length
            }),
        'warning'
      );
    }
    const separator = component.properties?.csvSeparator || ';';
    const charset = component.properties?.csvCharset || 'UTF-8';
    const onlyVisible = component.properties?.csvExportColumns !== 'all';
    const headingFieldName = component.properties?.csvColumnHeader === 'field';
    const rawValues = component.properties?.csvListMapped === 'false';
    const configs = getColumnConfigs();

    // Even “all” is bounded by the administrator's presentation grants.
    const displayedIds = (api.getAllDisplayedColumns() || []).map((column: any) => column.getColId());
    const candidateIds = onlyVisible ? displayedIds : (api.getColumns() || []).map((column: any) => column.getColId());
    const columns = exportableColumnIds(candidateIds, columnDefs, configs, displayedIds);
    // AG Grid treats an empty columnKeys array as its default export selection.
    if (!columns.length) {
      showToast(t('table.noColumnsAvailable', { defaultValue: 'No columns available' }), 'warning');
      return;
    }

    const params: any = {
      fileName: `${component.content || t('table.csvDefaultName', { defaultValue: 'Table data' })}` + `_${new Date().toISOString().slice(0, 10)}.csv`,
      suppressQuotes: false,
      columnSeparator: separator,
      columnKeys: columns,
      skipColumnHeaders: component.properties?.csvIncludeHeaders === 'false',
      processHeaderCallback: (p: any) =>
        headingFieldName ? (p?.column?.getColId() ?? '') : (p?.column?.getColDef?.()?.headerName ?? p?.column?.getColId() ?? ''),
      processCellCallback: (params: any) => {
        if (params.value == null) return '';
        if (rawValues) return String(params.value);
        const formattedValue = formatValue(params);
        const colId = params?.column?.colId ?? params?.colDef?.field;
        const config = (colId ? configs[colId] : undefined) as ColumnConfig | undefined;
        const format = config?.format ?? config?.dataType ?? 'string';
        if (config?.formatProfileId && presentation.formatProfiles?.[config.formatProfileId]?.format === 'number' && Number.isFinite(Number(params.value)))
          return String(params.value);
        if (format === 'number' || format === 'currency' || format === 'percent') {
          return formattedValue.replace(/\./g, '').replace(/,/g, '.');
        }
        return formattedValue;
      }
    };

    if (charset === 'UTF-8') {
      api.exportDataAsCsv(params);
      return;
    }
    // AG Grid cannot write other character sets: get the text, encode it
    // ourselves, offer it ourselves.
    const text = api.getDataAsCsv(params) || '';
    let data: BlobPart;
    if (charset === 'ISO-8859-1' || charset === 'windows-1252') {
      const bytes = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        bytes[i] = c < 256 ? c : 63; // '?'
      }
      data = bytes;
    } else {
      data = new Blob(['﻿', text]); // UTF-8 with BOM
    }
    const blob = new Blob([data], { type: `text/csv;charset=${charset.replace('-BOM', '')}` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = params.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [
    component.content,
    component.properties?.csvSeparator,
    component.properties?.csvIncludeHeaders,
    component.properties?.csvCharset,
    component.properties?.csvExportColumns,
    component.properties?.csvColumnHeader,
    component.properties?.csvListMapped,
    formatValue,
    getColumnConfigs,
    columnDefs,
    presentation.formatProfiles,
    loadState.truncated,
    serverState.active,
    serverTotal,
    rowData.length,
    t
  ]);

  return {
    exportToCsv
  };
}
