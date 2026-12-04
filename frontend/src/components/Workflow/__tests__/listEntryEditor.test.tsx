import React from 'react';
import {render, screen, fireEvent, cleanup, waitFor} from '@testing-library/react';
import {it, expect, vi, afterEach} from 'vitest';
import ListEntryEditor from '../ListEntryEditor';

vi.mock('react-i18next', () => ({useTranslation: () => ({t: (_key: string, fallback: string) => fallback})}));
vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({getBackendUrl: () => '', getApiHeaders: () => ({})}),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('edits the list entry fields the server reads', () => {
  const onChange = vi.fn();
  render(<ListEntryEditor configuration={{operation: 'create', list: 'allowed_keys'}} onChange={onChange}/>);
  fireEvent.change(screen.getByPlaceholderText('H'), {target: {value: 'H'}});
  expect(onChange).toHaveBeenLastCalledWith({operation: 'create', list: 'allowed_keys', level: 'H'});
  fireEvent.change(screen.getAllByRole('combobox')[0], {target: {value: 'end'}});
  expect(onChange).toHaveBeenLastCalledWith({operation: 'end', list: 'allowed_keys'});
});

it('offers the data id or a tenant property, never a fixed external id', async () => {
  const fetchMock = vi.fn(() => Promise.resolve({
    ok: true,
    json: () => Promise.resolve([
      {id: 1, name: 'Partner number', key: 'partner_id', cardinality: 'one'},
      {id: 2, name: 'Regions', key: 'regions', cardinality: 'many'},
    ]),
  } as Response));
  vi.stubGlobal('fetch', fetchMock);
  const onChange = vi.fn();
  const {rerender} = render(<ListEntryEditor configuration={{list: 'allowed_keys'}} onChange={onChange}/>);
  const numbering = screen.getAllByRole('combobox')[1] as HTMLSelectElement;
  expect([...numbering.options].map(o => o.value)).toEqual(['PLATFORM_ID', 'DATA_ID', 'PROPERTY']);
  expect(fetchMock).not.toHaveBeenCalled();

  fireEvent.change(numbering, {target: {value: 'PROPERTY'}});
  expect(onChange).toHaveBeenLastCalledWith({list: 'allowed_keys', tenantKey: 'PROPERTY'});

  rerender(<ListEntryEditor configuration={{list: 'allowed_keys', tenantKey: 'PROPERTY'}} onChange={onChange}/>);
  await waitFor(() => expect(screen.getByText('Partner number (partner_id)')).toBeTruthy());
  expect(screen.queryByText(/Regions/)).toBeNull();
  fireEvent.change(screen.getAllByRole('combobox')[2], {target: {value: 'partner_id'}});
  expect(onChange).toHaveBeenLastCalledWith({list: 'allowed_keys', tenantKey: 'PROPERTY', tenantKeyProperty: 'partner_id'});
});
