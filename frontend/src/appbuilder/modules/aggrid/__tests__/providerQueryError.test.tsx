import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { TableComponent } from '../components/TableComponent';

/* A grid bound to a failing named query (e.g. a data provider) shows the query's error text, not an empty grid. */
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
vi.mock('../components/TableHeader', () => ({ TableHeader: ({ error }: any) => <div role="status">{error || 'no error'}</div> }));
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
    useTableColumns: ({ setColumnDefs, setError }: any) => {
      React.useEffect(() => {
        setColumnDefs(fixture.definitions);
        // The column load finishes after the query failed and clears the table's error, as loadColumns does.
        const later = setTimeout(() => setError(null), 20);
        return () => clearTimeout(later);
      }, [setColumnDefs, setError]);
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

const component = {
  id: 'failing-provider',
  type: 'aggrid',
  content: 'Calls',
  properties: { autoLoad: 'false', showFilterPanel: 'false', queryName: 'calls' }
};

it('keeps the failing query error visible after the columns have loaded', async () => {
  fixture.pageQuery = {
    exists: true,
    data: [],
    loading: false,
    error: 'Query "calls": The target system cannot be reached right now.',
    truncated: false
  };
  render(<TableComponent component={component as any} editMode={false} />);
  await new Promise(resolve => setTimeout(resolve, 60));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('cannot be reached'));
});
