import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { TableComponent } from '../components/TableComponent';
import { ROW_ACTIONS_COLUMN_ID, parseRowActions } from '../components/RowActions';
import { BoundRender } from '../../../components/canvas/BoundRender';
import { getBindingContextSnapshot } from '../../../utils/binding';
import { OPEN_DRAWER_EVENT } from '../../../utils/drawerContext';
import { workflowFormContext } from '../../formbuilder/workflowFormContext';

// TableComponent with its real selection code; AG Grid is replaced by a stub
// that renders exactly the cells of the row-action column it receives.
const fixture = vi.hoisted(() => ({
  props: null as any,
  api: null as any,
  definitions: [] as any[],
  rows: [] as any[],
  nodes: [] as any[],
  noop: vi.fn(),
  asyncNoop: vi.fn(async () => []),
  empty: [] as any[],
  object: {},
  columns: () => [],
  pageQuery: { exists: false, data: [], loading: false, error: null, truncated: false },
  presentation: { formatProfiles: {} },
  i18n: { language: 'en', resolvedLanguage: 'en' },
  t: (_key: string, options: any) => options?.defaultValue || _key
}));
vi.mock('ag-grid-react', async () => {
  const React = await import('react');
  return {
    AgGridReact: React.forwardRef((props: any, ref) => {
      fixture.props = props;
      React.useImperativeHandle(ref, () => ({ api: fixture.api }), [fixture.api]);
      const column = (props.columnDefs || []).find((def: any) => def.colId === '__rowActions__');
      if (!column) return null;
      const Cell = column.cellRenderer;
      return (
        <div>
          {fixture.rows.map((row, index) => (
            <div key={index} data-testid={`row-${index}`}>
              <Cell data={row} node={fixture.nodes[index]} {...column.cellRendererParams} />
            </div>
          ))}
        </div>
      );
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

const actions = JSON.stringify([
  { id: 'link', label: 'Link', icon: 'Link', tone: 'primary', drawerId: 'link-drawer' },
  { id: 'split', label: 'Not the same', tone: 'danger', drawerId: 'split-drawer', visibleWhen: "{{row.status === 'open'}}" }
]);
const grid = (properties: Record<string, any> = {}) =>
  ({
    id: 'candidates-grid',
    type: 'aggrid',
    content: 'Candidates',
    properties: {
      autoLoad: 'false',
      showFilterPanel: 'false',
      columnConfigs: JSON.stringify({ pair_id: { field: 'pair_id' }, status: { field: 'status' } }),
      ...properties
    }
  }) as any;

beforeEach(() => {
  fixture.definitions = [{ field: 'pair_id' }, { field: 'status' }];
  fixture.rows = [
    { pair_id: 'P-1', status: 'closed' },
    { pair_id: 'P-2', status: 'open' }
  ];
  fixture.nodes = fixture.rows.map(() => ({ setSelected: vi.fn() }));
  (window as any).appBuilderPageId = 78;
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  fixture.props = null;
  fixture.api = null;
  ['capiscoSelectedRow', 'capiscoSelectedRows', 'capiscoSelectedRowOwner', 'capiscoSelectionPageId', 'appBuilderPageId'].forEach(
    key => delete (window as any)[key]
  );
});

it('a row action selects exactly that row as this grid (as a row click does), then opens its drawer with the row', async () => {
  const seen: string[] = [];
  const selected = vi.fn((event: Event) => seen.push(`row-selected:${(event as CustomEvent).detail.data?.pair_id}`));
  const opened = vi.fn((event: Event) => seen.push(`open:${(window as any).capiscoSelectedRowOwner}:${(event as CustomEvent).detail.data.pair_id}`));
  document.addEventListener('row-selected', selected);
  document.addEventListener(OPEN_DRAWER_EVENT, opened);
  try {
    render(<TableComponent component={grid({ rowActions: actions })} editMode={false} />);
    const second = await screen.findByTestId('row-1');
    fireEvent.click(within(second).getByRole('button', { name: 'Link' }));

    expect((window as any).capiscoSelectedRow).toBe(fixture.rows[1]);
    expect((window as any).capiscoSelectedRows).toEqual([fixture.rows[1]]);
    expect((window as any).capiscoSelectedRowOwner).toBe('candidates-grid');
    expect(fixture.nodes[1].setSelected).toHaveBeenCalledWith(true, true);
    expect((opened.mock.calls[0][0] as CustomEvent).detail).toEqual({ target: 'link-drawer', data: fixture.rows[1] });
    // Selection first, drawer second: the drawer's widgets mount on an already selected row.
    expect(seen).toEqual(['row-selected:P-2', 'open:candidates-grid:P-2']);

    // A workflow form bound to this grid's selection is ready for exactly this row.
    const schema = {
      workflowName: 'record_merge',
      fields: [{ id: 'pair_id', label: 'Pair', type: 'hidden', contextField: 'pair_id' }],
      context: {
        queryName: 'pair',
        keyFields: ['pair_id'],
        revisionField: 'revision',
        matchParams: {},
        selection: { owner: 'candidates-grid', matchFields: { pair_id: 'pair_id' } }
      }
    } as any;
    const query = { data: [{ pair_id: 'P-2', revision: 3 }], loading: false, error: null, exists: true, truncated: false };
    expect(workflowFormContext(schema, query, {}, getBindingContextSnapshot().selectionMeta)).toMatchObject({ ready: true, row: { pair_id: 'P-2' } });
  } finally {
    document.removeEventListener('row-selected', selected);
    document.removeEventListener(OPEN_DRAWER_EVENT, opened);
  }
});

it('evaluates visibleWhen per row with {{row.x}} and keeps the column out of the CSV export', async () => {
  const columns = ['pair_id', 'status', ROW_ACTIONS_COLUMN_ID].map(id => ({ getColId: () => id }));
  fixture.api = { getColumns: () => columns, getAllDisplayedColumns: () => columns, exportDataAsCsv: vi.fn() };
  render(<TableComponent component={grid({ rowActions: actions })} editMode={false} />);
  const first = await screen.findByTestId('row-0'),
    second = screen.getByTestId('row-1');
  expect(within(first).queryByRole('button', { name: 'Not the same' })).toBeNull();
  expect(within(second).getByRole('button', { name: 'Not the same' })).toBeTruthy();
  const column = fixture.props.columnDefs.at(-1);
  expect(column).toMatchObject({ colId: ROW_ACTIONS_COLUMN_ID, pinned: 'right', sortable: false, filter: false });

  fireEvent.click(screen.getByRole('button', { name: 'Export actual CSV' }));
  expect(fixture.api.exportDataAsCsv).toHaveBeenCalledWith(expect.objectContaining({ columnKeys: ['pair_id', 'status'] }));
});

it('leaves grids without rowActions exactly as they were', async () => {
  render(<TableComponent component={grid()} editMode={false} />);
  await waitFor(() => expect(fixture.props.columnDefs).toHaveLength(2));
  expect(fixture.props.columnDefs).toBe(fixture.definitions);
  expect(parseRowActions('not json')).toEqual([]);
  expect(parseRowActions('[{"id":"a"},{"label":"b"},{"id":"c","label":"C"},{"id":"c","label":"again"}]').map(a => a.id)).toEqual(['c']);
});

it('the page binding pass leaves rowActions (per-row templates) as written, other properties resolved', () => {
  (window as any).appBuilderPageParams = { title: 'Pairs' };
  const seen: any[] = [];
  const module = {
    templateProperties: ['rowActions'],
    render: (p: any) => {
      seen.push(p.component.properties);
      return <span />;
    }
  } as any;
  act(() => {
    render(<BoundRender module={module} rprops={{ component: grid({ rowActions: actions, heading: '{{params.title}}' }), editMode: false } as any} />);
  });
  expect(seen.at(-1).rowActions).toBe(actions);
  expect(seen.at(-1).heading).toBe('Pairs');
  delete (window as any).appBuilderPageParams;
});
