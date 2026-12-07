import React from 'react';
import {render, screen, fireEvent, cleanup} from '@testing-library/react';
import {it, expect, vi, afterEach} from 'vitest';
import ListEntryEditor from '../ListEntryEditor';

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({getBackendUrl: () => '', getApiHeaders: () => ({})}),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const lists = (columns: object[]) => vi.fn((url: string) => Promise.resolve({ok: true, json: () => Promise.resolve(
  url.endsWith('/columns') ? columns : {content: [{id: 4, name: 'Blocked cards', uniqueIdentifier: 'cards.blocked'}]})}));

it('ends an entry found by a column value, without asking for values', async () => {
  vi.stubGlobal('fetch', lists([{id: 1, columnName: 'card', isRequired: true}]));
  const onChange = vi.fn();
  render(<ListEntryEditor configuration={{operation: 'end', list: 'cards.blocked'}} onChange={onChange}/>);
  await screen.findByRole('option', {name: 'card'});
  expect(screen.queryByText('Values')).toBeNull();
  fireEvent.change(screen.getByLabelText('Column'), {target: {value: 'card'}});
  expect(onChange).toHaveBeenLastCalledWith({operation: 'end', list: 'cards.blocked', matchColumn: 'card'});
});

it('keeps a list that is not visible here by its identifier', () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ok: false, json: () => Promise.resolve({})})));
  render(<ListEntryEditor configuration={{operation: 'create', list: 'other.list'}} onChange={vi.fn()}/>);
  expect((screen.getByLabelText('List *') as HTMLSelectElement).value).toBe('other.list');
});
