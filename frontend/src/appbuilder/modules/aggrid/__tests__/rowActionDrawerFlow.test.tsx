/**
 * Row action -> drawer -> page query -> workflow form, end to end on one page. In a live installation a row
 * action on "similar-grid" opened its drawer with an empty record summary ("No data") and a form saying
 * "Select a current record": window.capiscoSelectedRow was null right after the click.
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { TableComponent } from '../components/TableComponent';
import { DrawerContainer } from '../../../components/canvas/DrawerContainer';
import { FormBuilderComponent } from '../../formbuilder/FormBuilderComponent';
import { usePageDataBridge, usePageQuery } from '../../../hooks/usePageData';
import { useAppBuilderStore } from '../../../store';
import type { PageQueryDef } from '../../../store/slices/pageQuerySlice';

const fixture = vi.hoisted(() => ({
  noop: vi.fn(),
  asyncNoop: vi.fn(async () => []),
  empty: [] as any[],
  object: {},
  columns: () => [],
  presentation: { formatProfiles: {} },
  i18n: { language: 'en', resolvedLanguage: 'en' },
  t: (key: string, options?: any) => options?.defaultValue || key,
  auth: { getBackendUrl: () => '/apps/test', getApiHeaders: () => ({}), user: { username: 'agent' } },
  execute: vi.fn()
}));

// AG Grid 34 as far as selection is concerned (see the file comment).
vi.mock('ag-grid-react', async () => {
  const React = await import('react');
  return {
    AgGridReact: React.forwardRef((props: any, ref) => {
      const live = React.useRef(props);
      live.current = props;
      const grid = React.useRef<{ data: any[] | null; nodes: any[] }>({ data: null, nodes: [] });
      const later = (fn: () => void) => setTimeout(fn, 0); // grid option callbacks are async in AG Grid
      const api = React.useMemo(() => {
        const known: Record<string, any> = {
          isDestroyed: () => false,
          getSelectedNodes: () => grid.current.nodes.filter(node => node.selected),
          forEachNode: (visit: (node: any) => void) => grid.current.nodes.forEach(visit),
          getDisplayedRowAtIndex: (index: number) => grid.current.nodes[index],
          getColumns: () => [],
          getAllDisplayedColumns: () => []
        };
        return new Proxy(known, { get: (target, name: string) => (name in target ? target[name] : () => undefined) });
      }, []);
      const nodeFor = (data: any, index: number): any => {
        const node: any = { data, rowIndex: index, selected: false, isSelected: () => node.selected };
        node.setSelected = (value: boolean, clearOthers?: boolean) => {
          if (value && clearOthers)
            grid.current.nodes.forEach(other => {
              if (other !== node && other.selected) {
                other.selected = false;
                later(() => live.current.onRowSelected?.({ api, node: other }));
              }
            });
          if (node.selected === value) return;
          node.selected = value;
          later(() => live.current.onRowSelected?.({ api, node }));
        };
        return node;
      };
      if (grid.current.data !== props.rowData) {
        const dropped = grid.current.nodes.filter(node => node.selected);
        dropped.forEach(node => {
          node.selected = false;
        });
        grid.current.data = props.rowData;
        grid.current.nodes = (props.rowData || []).map(nodeFor);
        dropped.forEach(node => later(() => live.current.onRowSelected?.({ api, node })));
        later(() => live.current.onRowDataUpdated?.({ api }));
      }
      React.useImperativeHandle(ref, () => ({ api }), [api]);
      const column = (props.columnDefs || []).find((def: any) => def.colId === '__rowActions__');
      const Cell = column?.cellRenderer;
      return (
        <div>
          {grid.current.nodes.map((node, index) => (
            <div key={index} className="ag-row" row-index={String(index)} data-testid={`row-${node.data.similar_group}`}>
              {Cell && <Cell data={node.data} node={node} {...column.cellRendererParams} />}
            </div>
          ))}
        </div>
      );
    })
  };
});
vi.mock('../components/TableHeader', () => ({ TableHeader: () => null }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: fixture.t, i18n: fixture.i18n }) }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => fixture.presentation }));
vi.mock('../../../utils/tenants', () => ({
  useTenants: () => false,
  needsTenants: () => false,
  tenantOptions: () => [],
  tenantDisplay: (v: any) => String(v ?? '')
}));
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
        setColumnDefs([{ field: 'similar_group' }, { field: 'label' }]);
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
// Network boundary of the workflow form.
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => fixture.auth }));
vi.mock('../../../../services/WorkflowService', () => ({
  default: class {
    executeWorkflow = fixture.execute;
    executeWorkflowById = fixture.execute;
  }
}));
vi.mock('../../../utils/toast', () => ({ showToast: vi.fn() }));
vi.mock('../components/WorkflowResultDialog', () => ({ WorkflowResultDialog: () => null }));

// The page: a list of similar groups, the pick for the selected one, and 14
// other tiles' queries that only carry translations and the page parameter.
const t = "'${t:query.project.similar.reason}'";
const queries: PageQueryDef[] = [
  { name: 'similar', datasetId: 7, sql: `SELECT similar_group, ${t} AS label FROM similar WHERE project_group_id = '\${param.project_group_id}'` },
  {
    name: 'similarPick',
    datasetId: 7,
    sql: `SELECT * FROM (SELECT similar_group, context_revision, ${t} AS reason FROM similar) s WHERE similar_group = '\${similar_group}'`
  },
  { name: 'graph', datasetId: 7, sql: `SELECT source, target, ${t} AS relation FROM edges WHERE project_group_id = '\${param.project_group_id}'` },
  ...Array.from({ length: 13 }, (_, i) => ({
    name: `tile${i}`,
    datasetId: 7,
    sql: `SELECT ${t}, '\${user.language}', '\${user.username}' FROM t${i} WHERE g = '\${param.project_group_id}'`
  }))
];
// Every answer is a NEW array of NEW objects - as from the server.
const answer = (name: string, sql: string): any[] => {
  if (name === 'similar')
    return [
      { similar_group: 'G1', label: 'reason' },
      { similar_group: 'G2', label: 'reason' }
    ];
  if (name === 'similarPick') {
    const group = /similar_group = '([^']*)'/.exec(sql)?.[1];
    return group ? [{ similar_group: group, context_revision: 4, reason: 'reason' }] : [];
  }
  return [{ value: name }];
};
const requests: string[] = [];
const fetchStub = vi.fn(async (_url: string, init: any) => {
  const body = JSON.parse(init.body);
  requests.push(body.queryName);
  return { ok: true, headers: new Headers(), json: async () => ({ rows: answer(body.queryName, body.query), hasMore: false }) };
});

const Page: React.FC = () => {
  usePageDataBridge(queries, true, true);
  return null;
};
const Pick: React.FC = () => {
  const pick = usePageQuery('similarPick');
  return <output data-testid="pick">{pick.loading ? 'loading' : pick.row ? pick.row.similar_group : 'No data'}</output>;
};
const grid = {
  id: 'similar-grid',
  type: 'aggrid',
  content: 'Similar',
  properties: {
    queryName: 'similar',
    pagination: 'false',
    heightMode: 'content',
    showFilterPanel: 'false',
    rowActions: JSON.stringify([{ id: 'review', label: 'Review', tone: 'primary', drawerId: 'similar-drawer' }])
  }
} as any;
const form = {
  id: 'similar-form',
  type: 'formbuilder',
  content: '',
  properties: {
    schema: JSON.stringify({
      workflowName: 'project_similar_decide',
      submitLabel: 'Decide',
      context: {
        queryName: 'similarPick',
        keyFields: ['similar_group'],
        revisionField: 'context_revision',
        minRevision: 0,
        matchParams: {},
        selection: { owner: 'similar-grid', matchFields: { similar_group: 'similar_group' } }
      },
      fields: [
        { id: 'similar_group', label: 'Group', type: 'hidden', contextField: 'similar_group' },
        { id: 'note', label: 'Note', type: 'text' }
      ]
    })
  }
} as any;
const drawer = { id: 'similar-drawer', presentation: 'drawer', drawerTitle: 'Similar group' } as any;

const renderPage = () =>
  render(
    <>
      <Page />
      <TableComponent component={grid} editMode={false} />
      <DrawerContainer container={drawer}>
        <Pick />
        <FormBuilderComponent component={form} editMode={false} />
      </DrawerContainer>
    </>
  );

beforeEach(() => {
  requests.length = 0;
  vi.stubGlobal('fetch', fetchStub);
  localStorage.setItem('user_data', JSON.stringify({ username: 'agent' }));
  (window as any).appBuilderPageParams = { project_group_id: 'PG-9' };
  (window as any).appBuilderPageId = 78;
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
  vi.unstubAllGlobals();
  localStorage.removeItem('user_data');
  ['capiscoSelectedRow', 'capiscoSelectedRows', 'capiscoSelectedRowOwner', 'capiscoSelectionPageId', 'appBuilderPageId', 'appBuilderPageParams'].forEach(
    key => delete (window as any)[key]
  );
});

const settle = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 20));
  });

it('a row action selects the row for the page: only the row-bound query reruns, it finds exactly that row, the form in the drawer is ready', async () => {
  renderPage();
  const row = await screen.findByTestId('row-G2');
  await settle();
  // Start-up: every query once; similarPick waits for a selection (nothing sent).
  expect([...requests].sort()).toEqual(
    queries
      .filter(q => q.name !== 'similarPick')
      .map(q => q.name)
      .sort()
  );
  requests.length = 0;

  fireEvent.click(within(row).getByRole('button', { name: 'Review' }));
  await settle();

  // Translations, user and page parameter are not row fields: one query, not 16.
  expect(requests).toEqual(['similarPick']);
  expect((window as any).capiscoSelectedRow?.similar_group).toBe('G2');
  expect((window as any).capiscoSelectedRowOwner).toBe('similar-grid');
  const panel = screen.getByRole('dialog');
  await waitFor(() => expect(within(panel).getByTestId('pick').textContent).toBe('G2'));
  expect(within(panel).queryByText(/Select a current record/)).toBeNull();
  expect((within(panel).getByRole('button', { name: 'Decide' }) as HTMLButtonElement).disabled).toBe(false);
});

it("a reload of the grid's own query (fresh row objects, AG Grid drops its selection) keeps the page selection and the ready form", async () => {
  renderPage();
  const row = await screen.findByTestId('row-G2');
  await settle();
  fireEvent.click(within(row).getByRole('button', { name: 'Review' }));
  await settle();
  const panel = screen.getByRole('dialog');
  await waitFor(() => expect(within(panel).getByTestId('pick').textContent).toBe('G2'));
  requests.length = 0;
  const cleared = vi.fn();
  const onSelected = (event: Event) => {
    if ((event as CustomEvent).detail?.data == null) cleared();
  };
  document.addEventListener('row-selected', onSelected);
  try {
    // A refresh button / refreshQueries: same records, new objects, new AG Grid nodes.
    await act(async () => {
      await useAppBuilderStore.getState().runPageQuery('similar', { force: true });
    });
    await settle();
  } finally {
    document.removeEventListener('row-selected', onSelected);
  }

  expect(requests).toEqual(['similar']);
  expect(cleared).not.toHaveBeenCalled();
  expect((window as any).capiscoSelectedRow?.similar_group).toBe('G2');
  // The page now holds the grid's fresh object, still owned by the grid.
  expect(useAppBuilderStore.getState().queryStates.similar.data).toContain((window as any).capiscoSelectedRow);
  expect((window as any).capiscoSelectedRowOwner).toBe('similar-grid');
  expect(within(panel).getByTestId('pick').textContent).toBe('G2');
  expect(within(panel).queryByText(/Select a current record/)).toBeNull();
});

it('a reload that no longer contains the selected record still clears the selection (no stale context)', async () => {
  renderPage();
  const row = await screen.findByTestId('row-G2');
  await settle();
  fireEvent.click(within(row).getByRole('button', { name: 'Review' }));
  await settle();
  fetchStub.mockImplementationOnce(async (_url: string, init: any) => {
    requests.push(JSON.parse(init.body).queryName);
    return { ok: true, headers: new Headers(), json: async () => ({ rows: [{ similar_group: 'G1', label: 'reason' }], hasMore: false }) } as any;
  });
  await act(async () => {
    await useAppBuilderStore.getState().runPageQuery('similar', { force: true });
  });
  await settle();
  expect((window as any).capiscoSelectedRow).toBeNull();
  const panel = screen.getByRole('dialog');
  await waitFor(() => expect(within(panel).getByTestId('pick').textContent).toBe('No data'));
  expect(within(panel).getByText(/Select a current record/)).toBeTruthy();
});
