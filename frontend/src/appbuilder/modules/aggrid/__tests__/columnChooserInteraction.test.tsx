import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TableComponent } from '../components/TableComponent';

// Real column/layout hooks and event handlers; only the grid boundary and I/O
// are modeled. New definitions reapply stateful values just as AG Grid does.
const fixture = vi.hoisted(() => ({
  props: null as any,
  api: null as any,
  layout: null as any,
  definitions: [] as any[],
  state: [] as any[],
  savePrivate: vi.fn(async () => {}),
  saveTable: vi.fn(async () => {}),
  updateFilter: vi.fn(async () => {}),
  filterSets: [] as any[],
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
      React.useImperativeHandle(ref, () => ({ api: fixture.api }), []);
      React.useEffect(() => {
        fixture.state = (props.columnDefs || []).map((def: any) => ({
          colId: def.colId || def.field,
          width: def.width || 120,
          flex: def.flex,
          hide: def.hide,
          pinned: def.pinned,
          sort: def.sort,
          sortIndex: def.sortIndex
        }));
      }, [props.columnDefs]);
      React.useEffect(() => {
        props.onGridReady({ api: fixture.api });
      }, []);
      return null;
    })
  };
});
vi.mock('../components/TableHeader', () => ({ TableHeader: ({ onColumnSettings }: any) => <button onClick={onColumnSettings}>Columns</button> }));
vi.mock('../../../services/UserSettingsService', () => ({ userSettingsService: { savePrivateView: (...args: any[]) => fixture.savePrivate(...args) } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: fixture.t, i18n: fixture.i18n }) }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => fixture.presentation }));
vi.mock('../../../utils/tenants', () => ({ useTenants: () => false, needsTenants: () => false, tenantOptions: () => [] }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => fixture.pageQuery }));
vi.mock('../../../hooks/useUserSettings', () => ({
  useUserSettings: () => ({
    filterSets: fixture.filterSets,
    loadingFilterSets: false,
    errorFilterSets: null,
    loadFilterSets: fixture.asyncNoop,
    saveFilterSet: fixture.asyncNoop,
    updateFilterSet: fixture.updateFilter,
    deleteFilterSet: fixture.asyncNoop,
    tableSettings: fixture.empty,
    loadTableSettings: fixture.asyncNoop,
    saveTableSetting: fixture.saveTable
  })
}));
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

const configs = {
  ticket_id: { field: 'ticket_id', title: 'Ticket', width: '210' },
  priority: { field: 'priority', title: 'Priority', width: '160' },
  agent: { field: 'agent', title: 'Agent', audience: 'optional', hidden: true, width: '180' },
  customer: { field: 'customer', title: 'Customer', audience: 'optional', hidden: true, width: '220' }
};
beforeEach(() => {
  fixture.state = [];
  fixture.filterSets = [];
  fixture.savePrivate.mockClear();
  fixture.saveTable.mockClear();
  fixture.updateFilter.mockClear();
  Object.assign(fixture.pageQuery, { exists: false, data: [], loading: false, error: null, truncated: false });
  fixture.api = {
    isDestroyed: () => false,
    sizeColumnsToFit: vi.fn(),
    getColumnState: () => fixture.state.map(s => ({ ...s })),
    applyColumnState: ({ state, applyOrder }: any) => {
      const byId = new Map(fixture.state.map(s => [s.colId, s]));
      state.forEach((s: any) => {
        if (byId.has(s.colId)) Object.assign(byId.get(s.colId), s);
      });
      if (applyOrder)
        fixture.state = [
          ...state.map((s: any) => byId.get(s.colId)).filter(Boolean),
          ...fixture.state.filter(s => !state.some((v: any) => v.colId === s.colId))
        ];
    }
  };
});

it('keeps the grid in loading state until a named read completes and suppresses empty-success UI on failure', async () => {
  const component = {
    id: 'loading-grid',
    type: 'aggrid',
    content: 'Read state',
    properties: { queryName: 'detail', autoLoad: 'false', showFilterPanel: 'false', columnConfigs: JSON.stringify(configs) }
  } as any;
  Object.assign(fixture.pageQuery, { exists: true, loading: true });
  const view = render(<TableComponent component={component} editMode={false} pageId={78} />);
  await waitFor(() => expect(fixture.props.loading).toBe(true));
  Object.assign(fixture.pageQuery, { loading: false, error: 'Source denied' });
  view.rerender(<TableComponent component={component} editMode={false} pageId={78} />);
  await waitFor(() => expect(fixture.props.suppressNoRowsOverlay).toBe(true));
  expect(fixture.props.loading).toBe(false);
  Object.assign(fixture.pageQuery, { loading: false, error: null, data: [] });
  view.rerender(<TableComponent component={component} editMode={false} pageId={78} />);
  await waitFor(() => expect(fixture.props.suppressNoRowsOverlay).toBe(false));
});
afterEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
it('keeps real-hook chooser order and resized width through close, reopen and the actual save handler', async () => {
  render(
    <React.StrictMode>
      <TableComponent
        component={
          {
            id: 'live-grid',
            type: 'aggrid',
            dataset: 'synthetic',
            content: 'Synthetic',
            properties: {
              autoLoad: 'false',
              showFilterPanel: 'false',
              query: 'SELECT ticket_id, priority, agent, customer FROM fixture',
              columnConfigs: JSON.stringify(configs)
            }
          } as any
        }
        editMode={false}
        pageId={78}
      />
    </React.StrictMode>
  );
  await waitFor(() => expect(fixture.state).toHaveLength(4));
  fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Customer', exact: true }));
  const row = screen.getByRole('checkbox', { name: 'Customer', exact: true }).parentElement!;
  for (let i = 0; i < 3; i++) fireEvent.click(row.querySelector('button[title="Move up"]')!);
  await waitFor(() => expect(fixture.state[0].colId).toBe('customer'));
  fireEvent.click(screen.getByRole('button', { name: 'Close', exact: true }));
  await waitFor(() => expect(fixture.state[0].colId).toBe('customer'));
  act(() => {
    fixture.state.find(s => s.colId === 'customer').width = 308;
    fixture.props.onColumnResized({ api: fixture.api, source: 'uiColumnResized', finished: true });
  });
  fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
  fireEvent.change(screen.getByLabelText('Save as a new private view (optional)'), { target: { value: 'My private view' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply & save', exact: true }));
  await waitFor(() => expect(fixture.savePrivate).toHaveBeenCalled());
  const saved = fixture.savePrivate.mock.calls[0][4];
  expect(saved.columnOrder[0]).toBe('customer');
  expect(saved.columnWidths.customer).toBe(308);
  await waitFor(() => expect(fixture.state[0]).toMatchObject({ colId: 'customer', width: 308 }));
});

it.each([false, true])('updates a named personal TABLE view with shared FILTER=%s without mutating its filters', async shared => {
  fixture.filterSets = [{ settingName: 'Existing view', filters: [], isDefault: false, shared, sharedAccess: 'VIEW', ownerUserId: 'other-user' }];
  render(
    <TableComponent
      component={
        {
          id: 'live-grid',
          type: 'aggrid',
          dataset: 'synthetic',
          content: 'Synthetic',
          properties: {
            autoLoad: 'false',
            showFilterPanel: 'false',
            query: 'SELECT ticket_id, priority, agent, customer FROM fixture',
            columnConfigs: JSON.stringify(configs)
          }
        } as any
      }
      editMode={false}
      pageId={78}
    />
  );
  await waitFor(() => expect(fixture.state).toHaveLength(4));
  fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
  const select = screen.getByRole('combobox', { name: /^View/ });
  fireEvent.change(select, { target: { value: 'Existing view' } });
  fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Customer', exact: true }));
  fireEvent.click(screen.getByRole('button', { name: 'Apply & save', exact: true }));
  await waitFor(() =>
    expect(fixture.saveTable).toHaveBeenCalledWith('Existing view', expect.objectContaining({ columnOrder: expect.arrayContaining(['customer']) }), false)
  );
  expect(fixture.updateFilter).not.toHaveBeenCalled();
  expect(fixture.savePrivate).not.toHaveBeenCalled();
});
