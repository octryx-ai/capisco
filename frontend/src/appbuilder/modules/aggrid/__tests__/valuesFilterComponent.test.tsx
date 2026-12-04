/**
 * The value-list filter as the user meets it in the column menu: the entries
 * drawn as the cell draws them, counts, the (empty) line, the search, ticking
 * and applying - and the fallback to a text condition when a column has too
 * many values for a list. Without a grid: AG Grid's hook is replaced by a
 * catcher for the callbacks the grid would call.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ValuesFilter } from '../components/ValuesFilter';

const grid = vi.hoisted(() => ({ callbacks: null as any }));
vi.mock('ag-grid-react', async (original) => ({
  ...(await original<any>()),
  useGridFilter: (callbacks: any) => { grid.callbacks = callbacks; }
}));
// The server boundary of the mapping lists; the cache in front of it stays real, as the cell renderer reads it.
vi.mock('../../../services/MappingListService', async (original) => ({
  ...(await original<any>()),
  setAuthContext: () => undefined,
  default: {
    getMappingListById: async (id: number) => ({ id, name: 'recommendation', items: id === 7
      ? [{ sourceValue: 'D', displayValue: 'Reject', customRenderer: 'badge' }, { sourceValue: 'C', displayValue: 'Review' }]
      : [] })
  }
}));

const RECOMMENDATION = [
  { sourceValue: 'F', sourceValues: ['accept'], displayValue: '→ Accept' },
  { sourceValue: 'C', displayValue: '→ Review' },
  { sourceValue: 'D', displayValue: '→ Reject' }
];

const rowsOf = (values: unknown[]) => values.map((rec, i) => ({ data: { id: i, rec }, rec }));

const setup = (options: { values?: unknown[]; model?: any; mappings?: any[]; listId?: string; context?: any; other?: (node: any) => boolean } = {}) => {
  const nodes = rowsOf(options.values ?? ['F', 'accept', 'C', 'C', 'D', null, 'Q']);
  const onModelChange = vi.fn();
  const colDef: any = { field: 'rec', cellRenderer: 'ValueMappingRenderer',
    userProvidedParams: { valueMappings: options.mappings ?? RECOMMENDATION, mappingListId: options.listId } };
  const props: any = {
    model: options.model ?? null,
    onModelChange,
    onUiChange: vi.fn(),
    getValue: (node: any) => node.rec,
    doesRowPassOtherFilter: options.other ?? (() => true),
    colDef,
    column: { getColId: () => 'rec' },
    api: { forEachNode: (cb: any) => nodes.forEach(cb), getFilterModel: () => ({}) },
    context: options.context,
    valuesFilter: { valueMappings: options.mappings ?? RECOMMENDATION, mappingListId: options.listId }
  };
  const view = render(<ValuesFilter {...props} />);
  return { ...view, onModelChange, props };
};

const open = async () => {
  await act(async () => { grid.callbacks.afterGuiAttached(); });
  await act(async () => { await Promise.resolve(); });
};

const line = (name: string) => screen.getByRole('checkbox', { name });

describe('value-list filter', () => {
  it('lists the mapping entries as the cell shows them, with counts and an (empty) line', async () => {
    setup();
    await open();
    expect(screen.getByText('→ Accept')).toBeTruthy();
    expect(screen.getByText('→ Reject')).toBeTruthy();
    // an unmapped value of the data, and the empty line
    expect(line('Q')).toBeTruthy();
    expect(line('(Empty)')).toBeTruthy();
    const counts = screen.getAllByRole('checkbox').map(box => box.closest('label')!.textContent);
    expect(counts).toEqual(['→ Accept2', '→ Review2', '→ Reject1', 'Q1', '(Empty)1']);
    // no model: everything is ticked
    expect(screen.getAllByRole('checkbox').every(box => (box as HTMLInputElement).checked)).toBe(true);
  });

  it('counts only rows that pass the other columns\' filters', async () => {
    setup({ other: node => node.rec !== 'C' });
    await open();
    expect(line('→ Review').closest('label')!.textContent).toBe('→ Review0');
  });

  it('untick and apply: the model names the technical values incl. aliases', async () => {
    const { onModelChange } = setup();
    await open();
    fireEvent.click(line('→ Review'));
    fireEvent.click(line('→ Reject'));
    fireEvent.click(line('Q'));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onModelChange).toHaveBeenLastCalledWith({ filterType: 'set', values: ['F', 'accept', null] });
  });

  it('search narrows the list; select none / all act on what the search shows', async () => {
    const { onModelChange } = setup();
    await open();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search values' }), { target: { value: 'rej' } });
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Select none' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search values' }), { target: { value: '' } });
    expect((line('→ Reject') as HTMLInputElement).checked).toBe(false);
    expect((line('→ Review') as HTMLInputElement).checked).toBe(true);
    // the search box answers Enter with Apply
    fireEvent.keyDown(screen.getByRole('searchbox', { name: 'Search values' }), { key: 'Enter' });
    expect(onModelChange).toHaveBeenLastCalledWith({ filterType: 'set', values: ['F', 'accept', 'C', 'Q', null] });
  });

  it('nothing ticked cannot be applied; Reset removes the filter', async () => {
    const { onModelChange } = setup({ model: { filterType: 'set', values: ['C'] } });
    await open();
    expect((line('→ Review') as HTMLInputElement).checked).toBe(true);
    expect((line('→ Reject') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(line('→ Review'));
    expect((screen.getByRole('button', { name: 'Apply' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onModelChange).toHaveBeenLastCalledWith(null);
  });

  it('filters rows in the browser by its model', () => {
    const { props } = setup({ model: { filterType: 'set', values: ['F', 'accept'] } });
    expect(grid.callbacks.doesFilterPass({ node: { rec: 'ACCEPT' } })).toBe(true);
    expect(grid.callbacks.doesFilterPass({ node: { rec: 'D' } })).toBe(false);
    void props;
  });

  it('a mapping list: its entries, no server question; counts only when the tile holds all rows', async () => {
    const loadDistinctValues = vi.fn();
    setup({ mappings: [], listId: '7', context: { valuesHoldAll: () => false, loadDistinctValues } });
    await open();
    expect(screen.getByText('Reject')).toBeTruthy();
    expect(screen.getByText('Review')).toBeTruthy();
    expect(loadDistinctValues).not.toHaveBeenCalled();
    expect(line('Reject').closest('label')!.textContent).toBe('Reject');
  });

  it('no mapping, server-paged tile: the server\'s values with counts', async () => {
    const loadDistinctValues = vi.fn(async () => ({ values: [{ value: 'Y', count: 40 }, { value: 'N', count: 2 }, { value: null, count: 1 }], capped: false }));
    setup({ mappings: [], context: { valuesHoldAll: () => false, loadDistinctValues } });
    await open();
    expect(loadDistinctValues).toHaveBeenCalledWith('rec', null);
    expect(screen.getAllByRole('checkbox').map(box => box.closest('label')!.textContent)).toEqual(['N2', 'Y40', '(Empty)1']);
  });

  it('too many values: a text condition instead of a list', async () => {
    const loadDistinctValues = vi.fn(async () => ({ values: [], capped: true }));
    const { onModelChange } = setup({ mappings: [], context: { valuesHoldAll: () => false, loadDistinctValues } });
    await open();
    expect(screen.getByRole('status').textContent).toContain('More than 200 different values');
    fireEvent.change(screen.getByRole('textbox', { name: 'Contains' }), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onModelChange).toHaveBeenLastCalledWith({ filterType: 'text', type: 'contains', filter: 'abc' });
  });

  it('a text condition already on the column is named, and the list can replace it', async () => {
    const { onModelChange } = setup({ model: { filterType: 'text', type: 'contains', filter: 'ject' } });
    await open();
    expect(screen.getByRole('status').textContent).toBe('Active condition: contains ject');
    fireEvent.click(line('Q'));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onModelChange).toHaveBeenLastCalledWith({ filterType: 'set', values: ['F', 'accept', 'C', 'D', null] });
  });
});
