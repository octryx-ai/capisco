import React, { useEffect, useMemo, useState } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { AllCommunityModule, ModuleRegistry } from 'ag-grid-community';
import type { ColDef } from 'ag-grid-community';
import { createGridTheme } from '../../modules/aggrid/shared/gridTheme';
import { detectVizMode } from '../../viz/theme';

ModuleRegistry.registerModules([AllCommunityModule]);

export interface RowsGridColumn {
  name: string;
  label?: string | null;
}

interface Props {
  rows: Array<Record<string, unknown>>;
  /** Column order and headers; without them the keys of the first row. */
  columns?: RowsGridColumn[];
  height?: number | string;
  /** accessible name of the grid */
  label: string;
}

/**
 * A read-only table of rows in the application's grid look (the AG Grid theme the table widget uses, following
 * light/dark) - for the drill panel and the builder's table view of the preview. Sorting and column resizing only.
 */
export const RowsGrid: React.FC<Props> = ({ rows, columns, height = 320, label }) => {
  const [dark, setDark] = useState(() => detectVizMode() === 'dark');
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => setDark(detectVizMode() === 'dark'));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  const theme = useMemo(() => createGridTheme('ag-theme-alpine', dark), [dark]);
  const columnDefs = useMemo<ColDef[]>(() => {
    const list: RowsGridColumn[] = columns && columns.length ? columns : Object.keys(rows[0] || {}).map(name => ({ name }));
    return list.map(c => ({ field: c.name, headerName: c.label || c.name, sortable: true, resizable: true, minWidth: 90, flex: 1,
      // field names may contain dots (none in chart answers, but drill rows are dataset columns)
      valueGetter: p => (p.data as Record<string, unknown> | undefined)?.[c.name] }));
  }, [columns, rows]);
  return (
    <div className="apb-cb-grid" role="region" aria-label={label} style={{ height }}>
      <AgGridReact theme={theme} rowData={rows} columnDefs={columnDefs} suppressCellFocus={false}
        defaultColDef={{ sortable: true, resizable: true }} animateRows={false} />
    </div>
  );
};

export default RowsGrid;
