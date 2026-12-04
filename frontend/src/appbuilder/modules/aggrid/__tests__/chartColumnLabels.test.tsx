import { renderHook } from '@testing-library/react';
import { useTableColumns } from '../hooks/useTableColumns';

vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => ({ formatProfiles: {} }) }));
vi.mock('../../../store', () => ({ useAppBuilderStore: { getState: () => ({ pageQueries: {} }) } }));

/** A table on a chart query names its columns with the answer's labels (metric and field labels), not the ids. */
test('chart column labels head untitled columns; a configured title wins', () => {
  const configs: Record<string, any> = { amount: { field: 'amount', title: 'Amount (custom title)' } };
  const params: any = {
    component: { id: 'grid', properties: {} }, editMode: false, columns: ['tenant_alias', 'returns', 'amount'], columnDataTypes: {},
    currentLayout: null, getColumnConfigs: () => configs, getActionSettings: () => ({}), setColumns: vi.fn(), setColumnDefs: vi.fn(), setError: vi.fn(),
    columnLabels: { tenant_alias: 'Tenant', returns: 'Returns', amount: 'Amount EUR · Sum' }
  };
  const { result } = renderHook(() => useTableColumns(params));
  const headers = Object.fromEntries(result.current.createColumnDefs(params.columns, []).map(c => [(c as any).field, c.headerName]));
  expect(headers).toEqual({ tenant_alias: 'Tenant', returns: 'Returns', amount: 'Amount (custom title)' });
});
