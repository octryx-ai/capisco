/**
 * Column definitions built from the column configuration.
 * Checks the fixes (width as a starting width, mapping list alongside local
 * mappings) and the wiring of the new display properties.
 */
import { renderHook } from '@testing-library/react';
import { ColumnConfig, ExtendedColDef } from '../shared/types';
import { useTableColumns } from '../hooks/useTableColumns';

const sharedTheme = vi.hoisted(() => ({ formatProfiles: {} }) as any);
const namedStore = vi.hoisted(() => ({ current: null as any }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => sharedTheme }));

// vi.mock instead of jest.mock: only vi.mock is hoisted above the imports.
vi.mock('../../../store', () => ({
  useAppBuilderStore: { getState: () => namedStore.current || { pageQueries: {}, runPageQuery: vi.fn() } }
}));
afterEach(() => {
  namedStore.current = null;
});

test('named schema discovery honors the explicitly reusable original snapshot', async () => {
  const runPageQuery = vi.fn(async () => [{ request_id: 'synthetic', known_at: '2026-10-20T11:10:00.123457Z' }]);
  namedStore.current = { pageQueries: { history: { reuseOnSameSqlFilters: true } }, runPageQuery };
  const setColumns = vi.fn();
  const { result } = renderHook(() =>
    useTableColumns({
      component: { id: 'history', properties: { queryName: 'history' } },
      editMode: false,
      columns: [],
      setColumns,
      setColumnDefs: vi.fn(),
      columnDataTypes: {},
      currentLayout: null,
      getColumnConfigs: () => ({}),
      getActionSettings: () => ({ showRowSelector: false, showCheckbox: false }) as any,
      setError: vi.fn()
    })
  );
  await result.current.loadColumns();
  expect(runPageQuery).toHaveBeenCalledExactlyOnceWith('history', { reuseSnapshot: true });
  expect(setColumns).toHaveBeenCalledWith(['request_id', 'known_at']);
});

const buildColumnDefs = (columnConfigs: Record<string, ColumnConfig>): ExtendedColDef[] => {
  const { result } = renderHook(() =>
    useTableColumns({
      component: { id: 'grid', properties: {} },
      editMode: false,
      columns: [],
      setColumns: vi.fn(),
      setColumnDefs: vi.fn(),
      columnDataTypes: {},
      currentLayout: null,
      getColumnConfigs: () => columnConfigs,
      getActionSettings: () => ({ showRowSelector: false, showCheckbox: false }) as any,
      setError: vi.fn()
    })
  );

  return result.current.createColumnDefs(Object.keys(columnConfigs), []) as ExtendedColDef[];
};

const buildSingleColumnDef = (config: ColumnConfig): ExtendedColDef => buildColumnDefs({ [config.field]: config })[0];

describe('width is a starting width, not an upper bound', () => {
  test('explicit flex shares spare space while keeping a readable configured minimum', () => {
    const colDef = buildSingleColumnDef({ field: 'owner', width: '220', flex: 2, minWidth: 180 });
    expect(colDef).toMatchObject({ flex: 2, minWidth: 180, suppressSizeToFit: false });
    expect(colDef.maxWidth).toBeUndefined();
  });
  test('a fixed width may define a larger minimum without enabling flex', () => {
    const colDef = buildSingleColumnDef({ field: 'ticket', width: '160', minWidth: 120 });
    expect(colDef).toMatchObject({ width: 160, minWidth: 120, flex: 0, suppressSizeToFit: true });
  });
  test('invalid flexibility leaves legacy sizing unchanged', () => {
    const colDef = buildSingleColumnDef({ field: 'ticket', width: '160', minWidth: -1, flex: -2 });
    expect(colDef).toMatchObject({ width: 160, minWidth: 80, flex: 0, suppressSizeToFit: true });
  });
  test('a configured width does not cap the column', () => {
    const colDef = buildSingleColumnDef({ field: 'category', width: '260' });
    expect(colDef.width).toBe(260);
    expect(colDef.maxWidth).toBeUndefined();
  });

  test('a configured width stays the starting width (no flex, no auto-fit)', () => {
    const colDef = buildSingleColumnDef({ field: 'category', width: '260' });
    expect(colDef.flex).toBe(0);
    expect(colDef.suppressSizeToFit).toBe(true);
    expect(colDef.minWidth).toBe(80);
  });

  test('very narrow columns can still be shown narrow', () => {
    const colDef = buildSingleColumnDef({ field: 'flag', width: '50' });
    expect(colDef.minWidth).toBe(50);
  });

  test('without a configured width everything stays as it was', () => {
    const colDef = buildSingleColumnDef({ field: 'plain' });
    expect(colDef.width).toBe(120);
    expect(colDef.minWidth).toBe(80);
    expect(colDef.maxWidth).toBe(300);
    expect(colDef.flex).toBeUndefined();
  });
});

describe('a mapping list is never discarded silently', () => {
  test('mappingListId together with useCustomRenderer "mapping"', () => {
    const colDef = buildSingleColumnDef({
      field: 'country',
      mappingListId: '1',
      useCustomRenderer: 'mapping',
      valueMappings: [{ sourceValue: '276', displayValue: 'Inland' }]
    });
    expect(colDef.cellRenderer).toBe('ValueMappingRenderer');
    expect(colDef.userProvidedParams?.mappingListId).toBe('1');
    expect(colDef.userProvidedParams?.valueMappings).toHaveLength(1);
  });

  test('mappingListId alone still sets the renderer', () => {
    const colDef = buildSingleColumnDef({ field: 'country', mappingListId: '1' });
    expect(colDef.cellRenderer).toBe('ValueMappingRenderer');
    expect(colDef.userProvidedParams?.mappingListId).toBe('1');
  });

  test('mappingListId does not overwrite another renderer', () => {
    const colDef = buildSingleColumnDef({
      field: 'country',
      mappingListId: '1',
      useCustomRenderer: 'flag'
    });
    expect(colDef.cellRenderer).toBe('FlagRenderer');
  });
});

describe('the new display properties', () => {
  test('displayFormat is passed through and needs no renderer type', () => {
    const colDef = buildSingleColumnDef({
      field: 'category',
      displayFormat: '${sourceValue} | ${displayValue}'
    });
    expect(colDef.userProvidedParams?.displayFormat).toBe('${sourceValue} | ${displayValue}');
    expect(colDef.cellRenderer).toBe('ValueMappingRenderer');
  });

  test('multiValueSeparator alone stays on one line, the entries go in the tooltip', () => {
    const colDef = buildSingleColumnDef({ field: 'hints', multiValueSeparator: ' | ' });
    expect(colDef.autoHeight).toBeUndefined();
    expect(colDef.cellRenderer).toBeUndefined();
    expect(colDef.userProvidedParams).toBeUndefined();
    expect((colDef.tooltipValueGetter as any)({ value: 'Many IPs | New vendor' })).toBe('▪ Many IPs\n▪ New vendor');
  });

  test('multiValueSeparator with wrapText puts the entries below one another', () => {
    const colDef = buildSingleColumnDef({ field: 'hints', multiValueSeparator: ' | ', wrapText: true });
    expect(colDef.userProvidedParams?.multiValueSeparator).toBe(' | ');
    expect(colDef.autoHeight).toBe(true);
    expect(colDef.cellRenderer).toBe('ValueMappingRenderer');
  });

  test('wrapText sets wrapping and an automatic row height', () => {
    const colDef = buildSingleColumnDef({ field: 'hints', wrapText: true });
    expect(colDef.wrapText).toBe(true);
    expect(colDef.autoHeight).toBe(true);
    expect(colDef.userProvidedParams?.wrapText).toBe(true);
  });

  test('wrapText alone does not force a renderer', () => {
    const colDef = buildSingleColumnDef({ field: 'hints', wrapText: true });
    expect(colDef.cellRenderer).toBeUndefined();
  });

  test('the colour ramp bounds are passed through', () => {
    const colDef = buildSingleColumnDef({
      field: 'score',
      useCustomRenderer: 'colorScale',
      colorStops: [
        { value: '0', color: '#16a34a' },
        { value: '100', color: '#dc2626' }
      ],
      colorScaleMin: '0',
      colorScaleMax: '999'
    });
    expect(colDef.userProvidedParams?.colorScaleMin).toBe(0);
    expect(colDef.userProvidedParams?.colorScaleMax).toBe(999);
  });

  test('the colour scale carries the column decimals and number locale', () => {
    const colDef = buildSingleColumnDef({ field: 'rate', useCustomRenderer: 'colorScale', decimals: 2, numberLocale: 'en-GB' } as any);
    expect(colDef.userProvidedParams).toMatchObject({ decimals: 2, numberLocale: 'en-GB' });
  });

  test('without the new properties the column stays unchanged', () => {
    const colDef = buildSingleColumnDef({ field: 'plain' });
    expect(colDef.cellRenderer).toBeUndefined();
    expect(colDef.autoHeight).toBeUndefined();
    expect(colDef.wrapText).toBeUndefined();
    expect(colDef.userProvidedParams).toBeUndefined();
  });
});

it('creates page link hrefs and new-tab targets through the app base helper', async () => {
  const { result } = renderHook(() =>
    useTableColumns({
      component: { id: 'grid', properties: { linkColumns: JSON.stringify({ decision: { pageId: 26, params: { decision: 'decision' }, target: '_blank' } }) } },
      editMode: false,
      columns: [],
      setColumns: vi.fn(),
      setColumnDefs: vi.fn(),
      columnDataTypes: {},
      currentLayout: null,
      getColumnConfigs: () => ({ decision: { field: 'decision' } }),
      getActionSettings: () => ({ showRowSelector: false, showCheckbox: false }) as any,
      setError: vi.fn()
    })
  );
  const column = result.current.createColumnDefs(['decision'], [{ decision: 0 }])[0];
  const link = (column.cellRenderer as any)({ data: { decision: 0 }, value: 0 });
  expect(link.props.href).toBe('/appbuilder/26/view?decision=0');
  expect(link.props.target).toBe('_blank');
  expect(link.props.rel).toBe('noopener noreferrer');
});
describe('configured timestamp pattern survives the date filter', () => {
  test('a non-link date uses the configured human-readable pattern', () => {
    const def = buildSingleColumnDef({ field: 'createdon', format: 'timestamp', dataType: 'timestamp', dateFormat: 'dd.MM.yyyy HH:mm', filterable: true });
    expect(typeof def.valueFormatter).toBe('function');
    expect((def.valueFormatter as any)({ value: '2026-10-08T07:14:00', column: { colId: 'createdon' }, colDef: { field: 'createdon' } })).toBe(
      '08.10.2026 07:14'
    );
  });
});

it('keeps a configured selection column narrow despite the grid flex/size-to-fit defaults', () => {
  const { result } = renderHook(() =>
    useTableColumns({
      component: { id: 'grid', properties: { rowSelectorWidth: '44' } },
      editMode: false,
      columns: [],
      setColumns: vi.fn(),
      setColumnDefs: vi.fn(),
      columnDataTypes: {},
      currentLayout: null,
      getColumnConfigs: () => ({}),
      getActionSettings: () => ({ showRowSelector: true, stickyRowSelector: true }) as any,
      setError: vi.fn()
    })
  );
  const selection = result.current.createColumnDefs([], [])[0];
  expect(selection).toMatchObject({ field: '__rowSelector__', width: 44, flex: 0, suppressSizeToFit: true, checkboxSelection: true, pinned: 'left' });
  expect(selection.minWidth).toBeLessThanOrEqual(44);
  expect(selection.maxWidth).toBeLessThanOrEqual(96);
});

test('shared amount formatter is applied to the real column definition and updates without reconfiguration', () => {
  const cfg = { amount: { field: 'amount', formatProfileId: 'amount' } };
  sharedTheme.formatProfiles = { amount: { format: 'number', decimals: 2, align: 'right' } };
  const column = buildColumnDefs(cfg)[0];
  expect((column.valueFormatter as any)({ value: 120, colDef: column })).toBe('120.00');
  expect(column.cellStyle).toMatchObject({ textAlign: 'right' });
  sharedTheme.formatProfiles = { amount: { format: 'number', decimals: 3 } };
  const next = buildColumnDefs(cfg)[0];
  expect((next.valueFormatter as any)({ value: 120, colDef: next })).toBe('120.000');
  sharedTheme.formatProfiles = {};
});

describe('configured timestamp zones use live shared profiles without rewriting source values', () => {
  test('uses an inherited explicit zone, then a local override, while naive source timestamps stay unlabelled', () => {
    sharedTheme.formatProfiles = { at: { format: 'timestamp', dateFormat: 'dd.MM.yyyy HH:mm', timeZone: 'Europe/Paris' } };
    const config = { field: 'at', formatProfileId: 'at' };
    const col = buildSingleColumnDef(config);
    const params = { value: '2026-07-01T12:30:00Z', column: { colId: 'at' }, colDef: { field: 'at' } };
    expect((col.valueFormatter as any)(params)).toBe('01.07.2026 14:30 Europe/Paris');
    expect((col.valueFormatter as any)({ ...params, value: '2026-07-01T12:30:00' })).toBe('01.07.2026 12:30');
    const override = buildSingleColumnDef({ ...config, timeZone: 'UTC' });
    expect((override.valueFormatter as any)(params)).toBe('01.07.2026 12:30 UTC');
    expect(config).toEqual({ field: 'at', formatProfileId: 'at' });
    expect(params.value).toBe('2026-07-01T12:30:00Z');
    sharedTheme.formatProfiles = {};
  });

  test('showTimeZone false keeps the converted time but drops the zone name, so the column needs only the dateFormat width', () => {
    const col = buildSingleColumnDef({ field: 'at', format: 'timestamp', dateFormat: 'dd.MM.yyyy HH:mm', timeZone: 'UTC', showTimeZone: false });
    const params = { value: '2026-07-01T14:30:00+02:00', column: { colId: 'at' }, colDef: { field: 'at' } };
    expect((col.valueFormatter as any)(params)).toBe('01.07.2026 12:30');
  });
});

test('internal link cells remain plain text until their declared tenant context is present', () => {
  const { result } = renderHook(() =>
    useTableColumns({
      component: {
        id: 'context-link',
        properties: {
          linkColumns: JSON.stringify({
            ticket_id: { pageId: 90, params: { ticket_id: 'ticket_id', tenant_id: 'tenant_id' }, requiredParams: ['ticket_id', 'tenant_id'] }
          })
        }
      },
      editMode: false,
      columns: [],
      setColumns: vi.fn(),
      setColumnDefs: vi.fn(),
      columnDataTypes: {},
      currentLayout: null,
      getColumnConfigs: () => ({ ticket_id: { field: 'ticket_id' } }),
      getActionSettings: () => ({ showRowSelector: false, showCheckbox: false }) as any,
      setError: vi.fn()
    })
  );
  const column = result.current.createColumnDefs(['ticket_id'])[0];
  expect((column.cellRenderer as any)({ data: { ticket_id: 'ticket-1' }, value: 'ticket-1' })).toBe('ticket-1');
  const link = (column.cellRenderer as any)({ data: { ticket_id: 'ticket-1', tenant_id: 1 }, value: 'ticket-1' });
  expect(link.type).toBe('a');
  expect(link.props.href).toContain('tenant_id=1');
});

test('readable link labels retain the exact technical ticket and tenant destination', () => {
  const config = {
    ticket_id: {
      pageId: 90,
      params: { ticket_id: 'ticket_id', tenant_id: 'tenant_id' },
      requiredParams: ['ticket_id', 'tenant_id'],
      labelField: 'ticket_number',
      label: 'Open ticket'
    }
  };
  const { result } = renderHook(() =>
    useTableColumns({
      component: { id: 'readable-ticket', properties: { linkColumns: JSON.stringify(config) } },
      editMode: false,
      columns: [],
      setColumns: vi.fn(),
      setColumnDefs: vi.fn(),
      columnDataTypes: {},
      currentLayout: null,
      getColumnConfigs: () => ({ ticket_id: { field: 'ticket_id' } }),
      getActionSettings: () => ({ showRowSelector: false, showCheckbox: false }) as any,
      setError: vi.fn()
    })
  );
  const column = result.current.createColumnDefs(['ticket_id'])[0];
  const data = { ticket_id: '00000000-0000-4000-8000-000000000002', tenant_id: '1', ticket_number: 'DEMO-1-000000001' };
  const link = (column.cellRenderer as any)({ data, value: data.ticket_id });
  expect(link.props.children).toBe(data.ticket_number);
  expect(link.props.href).toContain('ticket_id=' + data.ticket_id);
  expect(link.props.href).toContain('tenant_id=1');
  expect(link.props.href).not.toContain(data.ticket_number);
  const missing = (column.cellRenderer as any)({ data: { ...data, ticket_number: null }, value: data.ticket_id });
  expect(missing.props.children).toBe('Open ticket');
  const denied = (column.cellRenderer as any)({ data: { ...data, tenant_id: null }, value: data.ticket_id });
  expect(denied).toBe(data.ticket_number);
});

describe('configured default column order', () => {
  const definitions = (columnOrder: unknown, currentLayout: any = null) => {
    const { result } = renderHook(() =>
      useTableColumns({
        component: { id: 'ordered-grid', properties: { columnOrder } },
        editMode: false,
        columns: [],
        setColumns: vi.fn(),
        setColumnDefs: vi.fn(),
        columnDataTypes: {},
        currentLayout,
        getColumnConfigs: () => ({ ticket_id: { field: 'ticket_id' }, status: { field: 'status' }, tenant_id: { field: 'tenant_id' } }),
        getActionSettings: () => ({ showRowSelector: true }) as any,
        setError: vi.fn()
      })
    );
    return result.current.createColumnDefs(['ticket_id', 'status', 'tenant_id', 'context_id'], []).map(d => d.field);
  };
  test('editor order wins over JSON object insertion order without losing context', () => {
    expect(definitions('["tenant_id","ticket_id","tenant_id","unknown"]')).toEqual(['__rowSelector__', 'tenant_id', 'ticket_id', 'status', 'context_id']);
  });
  test('array order and malformed legacy order remain supported', () => {
    expect(definitions(['tenant_id', 'ticket_id'])).toEqual(['__rowSelector__', 'tenant_id', 'ticket_id', 'status', 'context_id']);
    expect(definitions('{invalid')).toEqual(['__rowSelector__', 'ticket_id', 'status', 'tenant_id', 'context_id']);
  });
  test('a saved personal order takes precedence over page defaults', () => {
    expect(definitions('["tenant_id","ticket_id"]', { columnOrder: ['status', 'ticket_id', 'tenant_id'] })).toEqual([
      '__rowSelector__',
      'status',
      'ticket_id',
      'tenant_id',
      'context_id'
    ]);
  });
});
