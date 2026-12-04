import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TableComponent } from '../components/TableComponent';

// This is the actual TableComponent boundary: AG Grid replaces stateful defaults when this prop's identity
// changes. Native Candidate 4 established the consequence (247/null -> 82/1 on selection,
// gridOptionsChanged).
const fixture = vi.hoisted(() => ({
  props: null as any,
  api: null as any,
  layout: null as any,
  definitions: [] as any[],
  noop: vi.fn(),
  asyncNoop: vi.fn(async () => []),
  empty: [] as any[],
  object: {},
  configs: () => ({}),
  columns: () => [],
  pageQuery: { exists: false, data: [], loading: false, error: null, truncated: false },
  presentation: { formatProfiles: {} },
  i18n: { language: 'en', resolvedLanguage: 'en' },
  t: (_key: string, options: any) => options?.defaultValue || _key,
  selected: vi.fn()
}));
vi.mock('ag-grid-react', async () => {
  const React = await import('react');
  return {
    AgGridReact: React.forwardRef((props: any, ref) => {
      fixture.props = props;
      React.useImperativeHandle(ref, () => ({ api: fixture.api }), [fixture.api]);
      return <button onClick={() => props.onCellClicked({ data: { row_id: 2 }, node: { setSelected: fixture.selected } })}>Select synthetic row</button>;
    })
  };
});
vi.mock('../components/TableHeader', () => ({ TableHeader: ({ onExportCsv }: any) => <button onClick={onExportCsv}>Export actual CSV</button> }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: fixture.t, i18n: fixture.i18n }) }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => fixture.presentation }));
vi.mock('../../../utils/tenants', () => ({ useTenants: () => false, needsTenants: () => false, tenantOptions: () => [] }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => fixture.pageQuery }));
vi.mock('../../../hooks/useUserSettings', () => ({
  useUserSettings: () => ({
    filterSets: fixture.empty,
    loadingFilterSets: false,
    errorFilterSets: null,
    loadFilterSets: fixture.asyncNoop,
    saveFilterSet: fixture.asyncNoop,
    updateFilterSet: fixture.asyncNoop,
    deleteFilterSet: fixture.asyncNoop,
    tableSettings: fixture.empty,
    loadTableSettings: fixture.asyncNoop,
    saveTableSetting: fixture.asyncNoop
  })
}));
vi.mock('../hooks/useTableLayout', () => ({
  useTableLayout: () => ({ tableLayoutCache: fixture.object, setTableLayoutCache: fixture.noop, currentLayout: fixture.layout, setCurrentLayout: fixture.noop })
}));
vi.mock('../hooks/useTableColumns', async () => {
  const React = await import('react');
  return {
    useTableColumns: ({ setColumnDefs }: any) => {
      React.useEffect(() => {
        setColumnDefs(fixture.definitions);
      }, [setColumnDefs]);
      return {
        formatProfileSignature: '',
        formatValue: fixture.noop,
        createColumnDefs: fixture.columns,
        createFilteredColumnDefs: fixture.columns,
        buildQueryWithVisibleColumns: fixture.noop,
        loadColumns: fixture.asyncNoop
      };
    }
  };
});
vi.mock('../hooks/useTableData', () => ({ useTableData: () => ({ loadData: fixture.asyncNoop }) }));
vi.mock('../hooks/useTableFilters', () => ({
  useTableFilters: () => ({
    activeFilters: fixture.empty,
    setActiveFilters: fixture.noop,
    runtimeFilterValues: fixture.object,
    setRuntimeFilterValues: fixture.noop,
    runtimeFilterOps: fixture.object,
    setRuntimeFilterOps: fixture.noop,
    savedFilterSets: fixture.empty,
    showSaveFilterDialog: false,
    setShowSaveFilterDialog: fixture.noop,
    showFilterManager: false,
    setShowFilterManager: fixture.noop,
    editingSystemFilter: null,
    setEditingSystemFilter: fixture.noop,
    editingFilterSet: null,
    setEditingFilterSet: fixture.noop,
    getStandardFilters: fixture.columns,
    getEffectiveFilters: fixture.columns,
    getDefaultSystemFilters: fixture.columns,
    requiredFiltersSatisfied: true,
    applyFiltersToQuery: fixture.noop,
    addUserFilter: fixture.noop,
    editFilter: fixture.noop,
    removeFilter: fixture.noop,
    clearAllFilters: fixture.noop,
    saveLocalFilterSet: fixture.noop,
    applySavedFilter: fixture.noop,
    updateSavedFilterSets: fixture.noop,
    updateSingleFilterSet: fixture.noop,
    quoteValue: fixture.noop,
    buildWhereFromFilters: fixture.noop
  })
}));

const component = (properties = {}) => ({
  id: 'stable-defaults',
  type: 'aggrid',
  content: 'Synthetic',
  properties: {
    autoLoad: 'false',
    showFilterPanel: 'false',
    ...properties
  }
});
afterEach(() => {
  vi.clearAllMocks();
  fixture.props = null;
  fixture.api = null;
  localStorage.clear();
  fixture.layout = null;
  fixture.definitions = [];
  delete window.capiscoSelectedRows;
  delete window.capiscoSelectedRow;
});

it('does not replace stateful grid defaults when selecting a row or rerendering presentation', async () => {
  const view = render(<TableComponent component={component() as any} editMode={false} />);
  await waitFor(() => expect(fixture.asyncNoop).toHaveBeenCalled());
  const initial = fixture.props.defaultColDef;
  fireEvent.click(screen.getByRole('button', { name: 'Select synthetic row' }));
  expect(fixture.selected).toHaveBeenCalledWith(true, true);
  expect(window.capiscoSelectedRows).toEqual([{ row_id: 2 }]);
  expect(fixture.props.defaultColDef).toBe(initial);
  view.rerender(<TableComponent component={component({ theme: 'ag-theme-balham' }) as any} editMode={false} />);
  expect(fixture.props.defaultColDef).toBe(initial);
});

it('updates actual configured permissions while preserving the existing comparison semantics', async () => {
  const view = render(<TableComponent component={component() as any} editMode={false} />);
  await waitFor(() => expect(fixture.asyncNoop).toHaveBeenCalled());
  const initial = fixture.props.defaultColDef;
  expect(initial).toMatchObject({ flex: 1, minWidth: 100, sortable: true, filter: true, resizable: true });
  view.rerender(
    <TableComponent component={component({ enableSorting: 'false', enableFilter: 'false', enableColumnResize: 'false' }) as any} editMode={false} />
  );
  const changed = fixture.props.defaultColDef;
  expect(changed).not.toBe(initial);
  expect(changed).toMatchObject({ flex: 1, minWidth: 100, sortable: false, filter: false, resizable: false });
  expect(changed.comparator).toBe(initial.comparator);
  expect(changed.comparator(null, 1)).toBe(-1);
  expect(changed.comparator(1, null)).toBe(1);
  expect(changed.comparator(2, 1)).toBe(1);
  expect(changed.comparator(1, 2)).toBe(-1);
  expect(changed.comparator(2, 2)).toBe(0);
});

it('wires personal order, fixed 277px width, pin and sort into the actual ready-grid boundary', async () => {
  const configs = { ticket: { field: 'ticket' }, customer: { field: 'customer', audience: 'optional' } };
  fixture.definitions = [
    { field: 'ticket', flex: 1 },
    { field: 'customer', flex: 1, hide: true }
  ];
  fixture.layout = {
    columnOrder: ['customer', 'ticket'],
    hiddenColumns: [],
    columnWidths: { customer: 277 },
    pinnedColumns: { left: ['customer'] },
    sortConfig: [{ colId: 'customer', sort: 'desc', sortIndex: 0 }]
  };
  render(<TableComponent component={component({ columnConfigs: JSON.stringify(configs) }) as any} editMode={false} />);
  const api = { isDestroyed: () => false, applyColumnState: vi.fn(), sizeColumnsToFit: vi.fn() };
  act(() => fixture.props.onGridReady({ api }));
  await waitFor(() =>
    expect(api.applyColumnState).toHaveBeenCalledWith(
      expect.objectContaining({
        applyOrder: true,
        state: expect.arrayContaining([expect.objectContaining({ colId: 'customer', width: 277, flex: null, pinned: 'left', sort: 'desc' })])
      })
    )
  );
  expect(api.sizeColumnsToFit).not.toHaveBeenCalled();
});

it.each(['all', 'visible'])('clamps actual CSV %s columnKeys to the published presentation grants', async mode => {
  localStorage.setItem('user_data', JSON.stringify({ roles: ['USER'] }));
  const configs = {
    ticket: { field: 'ticket' },
    internal: { field: 'internal', audience: 'internal' },
    denied: { field: 'denied', audience: 'optional', visibleRoles: 'ADMIN' },
    approved: { field: 'approved', audience: 'optional' },
    excluded: { field: 'excluded', exportable: false }
  };
  fixture.definitions = [
    ...Object.keys(configs).map(field => ({ field })),
    { field: 'legacy' },
    { field: 'unknownContext', hide: true },
    { field: '__select' }
  ];
  const all = fixture.definitions.map(def => ({ getColId: () => def.field }));
  const displayed = all.filter(col => !['approved', 'unknownContext'].includes(col.getColId()));
  fixture.api = { getColumns: () => all, getAllDisplayedColumns: () => displayed, exportDataAsCsv: vi.fn() };
  render(<TableComponent component={component({ columnConfigs: JSON.stringify(configs), csvExportColumns: mode }) as any} editMode={false} />);
  await waitFor(() => expect(fixture.props.columnDefs).toHaveLength(fixture.definitions.length));
  fireEvent.click(screen.getByRole('button', { name: 'Export actual CSV' }));
  expect(fixture.api.exportDataAsCsv).toHaveBeenCalledWith(
    expect.objectContaining({ columnKeys: mode === 'all' ? ['ticket', 'approved', 'legacy'] : ['ticket', 'legacy'] })
  );
});
it('does not invoke AG Grid default CSV selection when no permitted columns remain', async () => {
  fixture.definitions = [{ field: 'internal', hide: true }];
  const columns = [{ getColId: () => 'internal' }];
  fixture.api = { getColumns: () => columns, getAllDisplayedColumns: () => columns, exportDataAsCsv: vi.fn() };
  render(
    <TableComponent
      component={component({ columnConfigs: JSON.stringify({ internal: { field: 'internal', audience: 'internal' } }), csvExportColumns: 'all' }) as any}
      editMode={false}
    />
  );
  await waitFor(() => expect(fixture.props.columnDefs).toHaveLength(1));
  fireEvent.click(screen.getByRole('button', { name: 'Export actual CSV' }));
  expect(fixture.api.exportDataAsCsv).not.toHaveBeenCalled();
});
