import { act, renderHook } from '@testing-library/react';
import { useTableColumns } from '../hooks/useTableColumns';
const presentation = vi.hoisted(() => ({ formatProfiles: {} as any }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => presentation }));
const state = vi.hoisted(() => ({ runPageQuery: vi.fn(), pageQueries: {} }));
vi.mock('../../../store', () => ({ useAppBuilderStore: { getState: () => state } }));
afterEach(() => { presentation.formatProfiles = {}; vi.clearAllMocks(); });
const profile = { format: 'number', decimals: 0, numberLocale: 'fr-FR', align: 'right' };
const cell = { value: 147897, colDef: { field: 'n' } };
it('previously generated definitions use delayed shared profiles without a reload or local format snapshot', () => {
 const configs = { n: { field: 'n', dataType: 'number', formatProfileId: 'integer' } };
 const params: any = { component: { id: 'grid', properties: {} }, editMode: false, columns: [], setColumns: vi.fn(), setColumnDefs: vi.fn(),
  columnDataTypes: {}, currentLayout: null, getColumnConfigs: () => configs, getActionSettings: () => ({}), setError: vi.fn() };
 const { result, rerender } = renderHook(() => useTableColumns(params));
 const initial = result.current.createColumnDefs(['n'], []);
 expect((initial[0].valueFormatter as any)(cell)).toBe(new Intl.NumberFormat().format(147897));
 act(() => { presentation.formatProfiles = { integer: profile }; }); rerender();
 expect((initial[0].valueFormatter as any)(cell)).toBe(new Intl.NumberFormat('fr-FR').format(147897));
 const updated = result.current.createColumnDefs(['n'], []);
 expect(updated[0].cellStyle).toMatchObject({ textAlign: 'right' });
 expect(configs.n).not.toHaveProperty('numberLocale');
 expect(state.runPageQuery).not.toHaveBeenCalled();
});
it('profile refresh preserves current user width, order, sorting, visibility and pinning without querying', () => {
 const configs = { n: { field: 'n', dataType: 'number', formatProfileId: 'integer', width: '160' }, other: { field: 'other' } };
 const setColumnDefs = vi.fn();
 const params: any = { component: { id: 'grid', properties: {} }, editMode: false, columns: ['n', 'other'], setColumns: vi.fn(), setColumnDefs,
  columnDataTypes: {}, currentLayout: null, getColumnConfigs: () => configs, getActionSettings: () => ({}), setError: vi.fn(),
  getCurrentColumnState: () => [{ colId: 'other', width: 230, hide: false, pinned: null, sort: null, flex: null },
    { colId: 'n', width: 420, hide: true, pinned: 'left', sort: 'desc', sortIndex: 0, flex: 0 }] };
 const { rerender } = renderHook(() => useTableColumns(params));
 act(() => { presentation.formatProfiles = { integer: profile }; });
 params.component = { ...params.component, properties: { ...params.component.properties } }; params.columns = [...params.columns]; rerender();
 const updated = setColumnDefs.mock.calls.at(-1)![0];
 expect(updated.map((c: any) => c.field)).toEqual(['other', 'n']);
 expect(updated[1]).toMatchObject({ width: 420, hide: true, pinned: 'left', sort: 'desc', sortIndex: 0, flex: 0 });
 expect((updated[1].valueFormatter as any)(cell)).toBe(new Intl.NumberFormat('fr-FR').format(147897));
 expect(state.runPageQuery).not.toHaveBeenCalled();
});
it('live profile changes retain explicit local formatter overrides', () => {
 presentation.formatProfiles = { integer: profile };
 const configs = { n: { field: 'n', dataType: 'number', formatProfileId: 'integer', decimals: 2, numberLocale: 'en-US' } };
 const params: any = { component: { id: 'grid', properties: {} }, editMode: false, columns: [], setColumns: vi.fn(), setColumnDefs: vi.fn(),
  columnDataTypes: {}, currentLayout: null, getColumnConfigs: () => configs, getActionSettings: () => ({}), setError: vi.fn() };
 const { result, rerender } = renderHook(() => useTableColumns(params));
 const initial = result.current.createColumnDefs(['n'], [])[0];
 act(() => { presentation.formatProfiles = { integer: { ...profile, numberLocale: 'fr-FR', decimals: 3 } }; }); rerender();
 expect((initial.valueFormatter as any)(cell)).toBe('147,897.00');
});
