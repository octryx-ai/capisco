/**
 * A bar of dropdowns still showed Apply and Reset although a dropdown applies at once. The buttons now appear only
 * when a field waits for them, unless actionButtons is 'always'.
 */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FilterBarComponent } from '../FilterBarComponent';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o?: any) => o?.defaultValue ?? _k }) }));
vi.mock('../../../utils/tenants', () => ({ useTenants: () => false, tenantOptions: () => [], tenantError: () => null }));

const SHIFT = { name: 'shift', label: 'Shift', type: 'select', options: [{ value: 'early', label: 'Early' }, { value: 'late', label: 'Late' }] };
const bar = (filters: unknown[], properties: Record<string, unknown> = {}) => (
  <FilterBarComponent {...({ component: { id: 'bar', type: 'filterbar', content: '', properties: { filters: JSON.stringify(filters), ...properties } }, editMode: false } as any)} />
);

afterEach(() => {
  cleanup();
  delete (window as any).appBuilderPageFilters;
});

test('a bar of dropdowns applies on change without Apply or Reset', () => {
  render(bar([SHIFT]));
  fireEvent.change(screen.getByLabelText('Shift'), { target: { value: 'late' } });
  expect((window as any).appBuilderPageFilters?.shift).toBe('late');
  expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull();
});

test('actionButtons always keeps both buttons', () => {
  render(bar([SHIFT], { actionButtons: 'always' }));
  fireEvent.change(screen.getByLabelText('Shift'), { target: { value: 'late' } });
  expect(screen.getByRole('button', { name: 'Apply' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
});

test('a text field still needs Apply', () => {
  render(bar([SHIFT, { name: 'order', label: 'Order', type: 'text' }]));
  expect(screen.getByRole('button', { name: 'Apply' })).toBeInTheDocument();
});
