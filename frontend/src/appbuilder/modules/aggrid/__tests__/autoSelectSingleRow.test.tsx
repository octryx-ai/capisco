/** autoSelectSingleRow: a grid that shows exactly one row selects it, so actions and forms bound to it work without a click. */
import { renderHook } from '@testing-library/react';
import { onlyRowToSelect } from '../components/autoSelectRow';
import { useTableRowSelection } from '../components/useTableRowSelection';

const fakeApi = (rows: any[], selected: any[] = []) => {
  const nodes = rows.map(data => ({ data, setSelected: vi.fn() }));
  return {
    nodes,
    isDestroyed: () => false,
    getSelectedNodes: () => selected,
    getDisplayedRowCount: () => nodes.length,
    getDisplayedRowAtIndex: (i: number) => nodes[i],
    forEachNode: (fn: (n: any) => void) => nodes.forEach(fn)
  };
};

const hook = (properties: Record<string, unknown>) =>
  renderHook(() =>
    useTableRowSelection({
      component: { id: 'grid', type: 'aggrid', properties } as any,
      editMode: false,
      t: ((k: string, o?: any) => o?.defaultValue ?? k) as any,
      columnDefs: [],
      gridLocale: { ignoreEvent: () => false } as any,
      gridRef: { current: null } as any,
      rowData: [],
      activeFilters: [],
      gridWrapperRef: { current: null } as any,
      maxHeight: 400
    })
  ).result.current;

test('picks the only displayed row, nothing with several rows, a selection or the switch off', () => {
  expect(onlyRowToSelect(fakeApi([{ id: 1 }]), true)?.data).toEqual({ id: 1 });
  expect(onlyRowToSelect(fakeApi([{ id: 1 }, { id: 2 }]), true)).toBeNull();
  expect(onlyRowToSelect(fakeApi([{ id: 1 }], [{}]), true)).toBeNull();
  expect(onlyRowToSelect(fakeApi([{ id: 1 }]), false)).toBeNull();
});

test('the grid selects its only row when its data arrives', () => {
  const api = fakeApi([{ case_id: 'C-1' }]);
  hook({ autoSelectSingleRow: 'true' }).restoreSelectionParam(api);
  expect(api.nodes[0].setSelected).toHaveBeenCalledWith(true, true);
});

test('without the switch nothing is selected', () => {
  const api = fakeApi([{ case_id: 'C-1' }]);
  hook({}).restoreSelectionParam(api);
  expect(api.nodes[0].setSelected).not.toHaveBeenCalled();
});
