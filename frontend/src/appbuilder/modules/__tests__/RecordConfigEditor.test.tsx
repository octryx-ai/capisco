import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { RecordConfigEditor } from '../RecordConfigEditor';
const state = vi.hoisted(() => ({ t: (key: string, options: any) => options?.defaultValue || key }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: state.t }) }));
vi.mock('../../hooks/usePageData', () => ({ usePageQuery: () => ({ data: [] }) }));
test('visual edits, reorder, add and remove retain advanced mapping and compound link configuration', () => {
  const entries = [
    {
      field: 'amount',
      label: 'Amount',
      suffixMappingListId: '23',
      unknownOption: { a: 1 },
      link: { pageId: 101, params: { order_ref: 'id', order_tenant_id: 'tenant', timestamp_utc: 'time' } }
    },
    { field: 'status', label: 'Status' }
  ];
  const update = vi.fn();
  const props = { value: JSON.stringify(entries), configKey: 'fields', label: 'Fields', onChange: update };
  const r = render(<RecordConfigEditor {...props} />);
  expect(r.queryByRole('textbox', { name: 'Configuration JSON' })).toBeNull();
  fireEvent.change(r.getAllByLabelText('Label')[0], { target: { value: 'Value' } });
  expect(JSON.parse(update.mock.calls.at(-1)![0])[0]).toEqual({ ...entries[0], label: 'Value' });
  fireEvent.click(r.getAllByRole('button', { name: 'Move down' })[0]);
  expect(JSON.parse(update.mock.calls.at(-1)![0])).toEqual([entries[1], entries[0]]);
  fireEvent.click(r.getByRole('button', { name: 'Add entry' }));
  expect(JSON.parse(update.mock.calls.at(-1)![0]).slice(0, 2)).toEqual(entries);
  fireEvent.click(r.getAllByRole('button', { name: 'Remove entry' })[1]);
  expect(JSON.parse(update.mock.calls.at(-1)![0])).toEqual([entries[0]]);
  expect([...r.container.querySelectorAll('datalist option')].map(x => x.getAttribute('value'))).toEqual(['amount', 'status']);
});
test('invalid expert JSON is retained with a visible repair path', () => {
  const update = vi.fn();
  const r = render(<RecordConfigEditor value="{broken" configKey="roles" label="Roles" onChange={update} />);
  expect(r.getByRole('alert')).toBeVisible();
  expect(r.getByRole('textbox', { name: 'Configuration JSON' })).toHaveValue('{broken');
  expect(r.getByRole('button', { name: 'Add entry' })).toBeDisabled();
  expect(update).not.toHaveBeenCalled();
});
