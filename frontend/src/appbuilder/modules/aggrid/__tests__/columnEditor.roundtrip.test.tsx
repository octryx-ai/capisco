/**
 * The column editor rows (name, pin, eye, inline settings, drag) must write
 * columnConfigs / columnOrder exactly as the stored JSON expects: one change
 * at a time, every other column, key and the key order untouched.
 */
import React, { useState } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('../../../services/MappingListService', () => ({
  __esModule: true,
  default: { getAllMappingLists: vi.fn().mockResolvedValue([]) },
  setAuthContext: vi.fn()
}));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));

import { ColumnsSection } from '../properties/sections/ColumnsSection';
import { movedOrder, orderColumns, withColumnUpdate, withSticky, withVisibility } from '../properties/sections/columns/columnConfigStore';

const stored = {
  b: { field: 'b', width: '120', custom: 'keep', sortNulls: 'database' },
  a: {
    field: 'a',
    title: 't:col.alpha',
    useCustomRenderer: 'mapping',
    valueMappings: [{ sourceValue: '1', displayValue: 'One' }],
    audience: 'optional',
    hidden: true
  }
};

function Harness({ onWrite }: { onWrite: (properties: any) => void }) {
  const [component, setComponent] = useState<any>({ id: 'grid', properties: { columnConfigs: JSON.stringify(stored), other: 'x' } });
  const [active, setActive] = useState<string | null>(null);
  return (
    <ColumnsSection
      component={component}
      containerId="c"
      columns={['a', 'b', 'c']}
      columnDataTypes={{ a: 'number', b: 'string', c: 'date' }}
      isLoadingColumns={false}
      columnError={null}
      fetchColumns={vi.fn()}
      activeColumnConfig={active}
      setActiveColumnConfig={setActive}
      onUpdateComponent={(_id, _parent, updates) => {
        onWrite(updates.properties);
        setComponent((before: any) => ({ ...before, ...updates }));
      }}
    />
  );
}

const row = (name: string) => screen.getByText(name, { exact: true, selector: '.apb-grid-col__name' }).closest('.apb-grid-col') as HTMLElement;

test('edit label, width, hide, pin and reorder: only the touched values change, keys and order stay', async () => {
  const writes: any[] = [];
  await act(async () => {
    render(<Harness onWrite={properties => writes.push(properties)} />);
  });

  // Open b inline and edit its label and width.
  fireEvent.click(within(row('b')).getByRole('button', { name: /^b/ }));
  fireEvent.change(within(row('b')).getByLabelText('Display name'), { target: { value: 'Beta' } });
  fireEvent.change(within(row('b')).getByLabelText('Width'), { target: { value: '200' } });
  // Hide b, pin the not yet configured column c.
  fireEvent.click(within(row('b')).getByTitle('Hide the column'));
  fireEvent.click(within(row('c')).getByTitle('Pin the column'));

  const last = writes.at(-1);
  expect(last.other).toBe('x');
  const configs = JSON.parse(last.columnConfigs);
  expect(Object.keys(configs)).toEqual(['b', 'a', 'c']);
  expect(configs.b).toEqual({ field: 'b', width: '200', custom: 'keep', sortNulls: 'database', title: 'Beta', hidden: true });
  expect(configs.a).toEqual(stored.a);
  expect(configs.c).toEqual({ field: 'c', sticky: true });
  // Strings stay strings: the width is stored as typed text, as before.
  expect(typeof configs.b.width).toBe('string');

  // Drag c onto a: the order is stored as a JSON list, the configs are not touched.
  const before = last.columnConfigs;
  fireEvent.dragStart(row('c').querySelector('.apb-grid-col__handle')!);
  fireEvent.drop(row('a'));
  expect(JSON.parse(writes.at(-1).columnOrder)).toEqual(['c', 'a', 'b']);
  expect(writes.at(-1).columnConfigs).toBe(before);

  // Showing a hidden column with an audience moves the audience along (unchanged rule).
  fireEvent.click(within(row('a')).getByTitle('Show the column'));
  expect(JSON.parse(writes.at(-1).columnConfigs).a).toMatchObject({ hidden: false, audience: 'default', valueMappings: stored.a.valueMappings });
});

test('the store helpers: no write when nothing changes; unknown columns follow the saved order', () => {
  const raw = JSON.stringify(stored);
  expect(withVisibility(raw, { a: true })).toBeNull();
  expect(withVisibility(raw, { b: false })).not.toBeNull(); // undefined -> false is a change, as before
  expect(withSticky(JSON.stringify({ a: { field: 'a', sticky: true } }), { a: true })).toBeNull();
  expect(JSON.parse(withColumnUpdate(raw, 'new', { width: '90' })).new).toEqual({ field: 'new', width: '90' });
  expect(orderColumns(['a', 'b', 'c', 'd'], '["c","gone","a"]')).toEqual(['c', 'a', 'b', 'd']);
  expect(orderColumns(['a', 'b'], 'not json')).toEqual(['a', 'b']);
  expect(movedOrder(['a', 'b', 'c'], 'a', 'c')).toEqual(['b', 'c', 'a']);
  expect(movedOrder(['a', 'b'], 'a', 'a')).toBeNull();
});
