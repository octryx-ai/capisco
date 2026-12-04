import { renderHook } from '@testing-library/react';
import { useTableColumns } from '../hooks/useTableColumns';

const presentation = vi.hoisted(() => ({ formatProfiles: {} }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => presentation }));
vi.mock('../../../store', () => ({ useAppBuilderStore: { getState: () => ({ pageQueries: {} }) } }));

const setup = () => {
  const configs: Record<string, any> = { ticket_id: { field: 'ticket_id' }, tenant: { field: 'tenant' } };
  const params: any = {
    component: { id: 'grid', properties: { columnConfigs: JSON.stringify(configs) } },
    editMode: false, columns: ['ticket_id', 'tenant'], columnDataTypes: {},
    currentLayout: null, getColumnConfigs: () => configs,
    getActionSettings: () => ({}), setColumns: vi.fn(), setColumnDefs: vi.fn(), setError: vi.fn()
  };
  const hook = renderHook(() => useTableColumns(params));
  const tenant = () => hook.result.current.createColumnDefs(params.columns, []).find(c => c.field === 'tenant')!;
  return { ...hook, params, configs, tenant };
};

afterEach(() => { localStorage.removeItem('user_data'); vi.unstubAllGlobals(); });

it('applies an asynchronously loaded personal view without needing a property change', () => {
  const { params, rerender, tenant } = setup();
  expect(tenant().hide).toBe(false);
  params.currentLayout = { hiddenColumns: ['tenant'], columnOrder: ['ticket_id', 'tenant'] };
  rerender();
  expect(tenant().hide).toBe(true);
});

it('uses Builder visibility in edit mode and restores the personal view in the viewer', () => {
  const { params, rerender, tenant, configs } = setup();
  params.currentLayout = { hiddenColumns: ['tenant'] };
  params.editMode = true;
  rerender();
  expect(tenant().hide).toBe(false);
  configs.tenant = { field: 'tenant', hidden: true };
  params.component = { ...params.component, properties: { columnConfigs: JSON.stringify(configs) } };
  rerender();
  expect(tenant().hide).toBe(true);
  configs.tenant = { field: 'tenant', hidden: false };
  params.component = { ...params.component, properties: { columnConfigs: JSON.stringify(configs) } };
  rerender();
  expect(tenant().hide).toBe(false);
  params.editMode = false;
  rerender();
  expect(tenant().hide).toBe(true);
  expect(params.currentLayout.hiddenColumns).toEqual(['tenant']);
});

it('keeps explicit configuration and role restrictions authoritative in the viewer', () => {
  localStorage.setItem('user_data', JSON.stringify({ roles: ['USER'] }));
  const { params, configs, rerender, tenant } = setup();
  params.currentLayout = { hiddenColumns: [] };
  configs.tenant = { field: 'tenant', visibleRoles: 'ADMIN' };
  params.component = { ...params.component, properties: { columnConfigs: JSON.stringify(configs) } };
  rerender();
  expect(tenant().hide).toBe(true);
  params.editMode = true;
  rerender();
  expect(tenant().hide).toBe(false);
  configs.tenant = { field: 'tenant', hidden: true };
  params.component = { ...params.component, properties: { columnConfigs: JSON.stringify(configs) } };
  rerender();
  expect(tenant().hide).toBe(true);
});

it('keeps hidden navigation/context fields and SQL aliases in both viewer and editor queries', () => {
  const { result, params, rerender } = setup();
  const query = 'SELECT e.id AS ticket_id, e.tenant_id AS tenant, e.customer_id FROM tickets e';
  params.currentLayout = { hiddenColumns: ['tenant'], columnOrder: ['ticket_id', 'tenant'] };
  rerender();
  expect(result.current.buildQueryWithVisibleColumns(query)).toBe(query);
  params.editMode = true;
  rerender();
  expect(result.current.buildQueryWithVisibleColumns(query)).toBe(query);
});

it('refreshes provisional columns when sparse formatting configuration changes', async () => {
  const { result, params, rerender } = setup();
  expect(await result.current.loadColumnsFromDatabase()).toEqual(['ticket_id', 'tenant']);
  params.component = { ...params.component, properties: { columnConfigs: '{"ticket_id":{},"event_key":{}}' } };
  rerender();
  expect(await result.current.loadColumnsFromDatabase()).toEqual(['ticket_id', 'event_key']);
});

it('does not let a delayed schema probe from the previous source replace current columns', async () => {
  let resolveA!: (response: any) => void;
  const responseA = new Promise(resolve => { resolveA = resolve; });
  vi.stubGlobal('fetch', vi.fn()
    .mockImplementationOnce(() => responseA)
    .mockResolvedValueOnce({ ok: true, json: async () => ({ columns: ['current_field'], rows: [] }) }));
  const { result, params, rerender } = setup();
  params.component = { id: 'grid', dataset: 'source-a', properties: { query: 'SELECT old_field FROM a' } };
  rerender();
  const loadA = result.current.loadColumns();
  params.component = { id: 'grid', dataset: 'source-b', properties: { query: 'SELECT current_field FROM b' } };
  rerender();
  await result.current.loadColumns();
  expect(params.setColumns).toHaveBeenLastCalledWith(['current_field']);
  const calls = params.setColumns.mock.calls.length;
  resolveA({ ok: true, json: async () => ({ columns: ['old_field'], rows: [] }) });
  await loadA;
  expect(params.setColumns).toHaveBeenCalledTimes(calls);
  expect(params.setColumns).toHaveBeenLastCalledWith(['current_field']);
});

it('preserves restrictive legacy private hiding of an unconfigured result field without changing the Builder default',()=>{
 const {params,configs,rerender,tenant}=setup();
 delete configs.tenant;
 params.component={...params.component,properties:{columnConfigs:JSON.stringify(configs)}};
 rerender();expect(tenant().hide).toBe(false);
 params.currentLayout={columnOrder:['ticket_id','tenant'],hiddenColumns:['tenant']};
 rerender();expect(tenant().hide).toBe(true);expect(tenant().lockVisible).toBe(true);
 params.editMode=true;rerender();expect(tenant().hide).toBe(false);
 params.editMode=false;rerender();expect(tenant().hide).toBe(true);
 params.currentLayout={columnOrder:['ticket_id','tenant'],hiddenColumns:[]};
 rerender();expect(tenant().hide).toBe(false);
});
