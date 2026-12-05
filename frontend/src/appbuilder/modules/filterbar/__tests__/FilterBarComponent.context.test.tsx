import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FilterBarComponent } from '../FilterBarComponent';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o?: any) => o?.defaultValue ?? _k }) }));
vi.mock('../../../utils/tenants', () => ({ useTenants: () => true, tenantOptions: () => [], tenantError: () => null }));

const widget = { component: { id: 'bi-context', type: 'filterbar', content: '', properties: { filters: JSON.stringify([
  { name: 'tenant', type: 'select', defaultValue: 'nord', urlParam: 'tenant', options: [{ value: 'nord', label: 'North' }, { value: 'sued', label: 'South' }] },
  { name: 'date_from', type: 'date', defaultValue: '2026-10-04', urlParam: 'date_from' }
]) } }, editMode: false } as any;

afterEach(() => { cleanup(); window.history.replaceState({}, '', '/'); delete (window as any).appBuilderPageFilters; });

test('drilldown prefills the visible filter and the query context; later user edits remain effective', () => {
  window.history.replaceState({}, '', '/?tenant=sued&date_from=2026-10-06');
  render(<FilterBarComponent {...widget} />);
  expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('sued');
  expect((window as any).appBuilderPageFilters).toEqual({ tenant: 'sued', date_from: '2026-10-06' });
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'nord' } });
  expect((window as any).appBuilderPageFilters.tenant).toBe('nord');
  fireEvent.change(document.querySelector('input[type="date"]')!, { target: { value: '2026-10-05' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect((window as any).appBuilderPageFilters.date_from).toBe('2026-10-05');
});

test('a new URL context resets the same widget without retaining the previous tenant', () => {
  window.history.replaceState({}, '', '/?tenant=sued');
  const { rerender } = render(<FilterBarComponent {...widget} />);
  window.history.replaceState({}, '', '/?tenant=nord&date_from=2026-10-08');
  rerender(<FilterBarComponent {...widget} />);
  expect((window as any).appBuilderPageFilters).toEqual({ tenant: 'nord', date_from: '2026-10-08' });
  expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('nord');
});

test('an unrelated URL change preserves a user-edited filter', () => {
  window.history.replaceState({}, '', '/?tenant=sued');
  const { rerender } = render(<FilterBarComponent {...widget} />);
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'nord' } });
  window.history.replaceState({}, '', '/?tenant=sued&toolbar=expanded');
  rerender(<FilterBarComponent {...widget} />);
  expect((window as any).appBuilderPageFilters.tenant).toBe('nord');
});

test('an unavailable URL option stays visible instead of appearing as All', () => {
  window.history.replaceState({}, '', '/?tenant=unavailable');
  render(<FilterBarComponent {...widget} />);
  expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('unavailable');
  expect(screen.getByRole('option', { name: 'unavailable' })).toBeDisabled();
  expect((window as any).appBuilderPageFilters.tenant).toBe('unavailable');
});

test('required select starts at Select with no tenant silently chosen, then publishes explicit choice', () => {
  const properties = { filters: JSON.stringify([{ name: 'tenant', label: 'Tenant', type: 'select', allowAll: false, required: true,
    options: [{ value: 'nord', label: 'North' }, { value: 'sued', label: 'South' }] }]) };
  render(<FilterBarComponent {...widget} component={{ ...widget.component, properties: { ...properties, actionButtons: 'always' } }} />);
  const select = screen.getByRole('combobox');
  expect(select).toHaveValue('');
  expect(select).toBeRequired();
  expect(screen.getByRole('option', { name: 'Select' })).toBeDisabled();
  expect(screen.queryByRole('option', { name: 'All' })).toBeNull();
  expect((window as any).appBuilderPageFilters).toEqual({});
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
  fireEvent.change(select, { target: { value: 'sued' } });
  expect((window as any).appBuilderPageFilters).toEqual({ tenant: 'sued' });
  expect(screen.getByRole('button', { name: 'Apply' })).not.toBeDisabled();
});

test('default select keeps All and an empty selection for legacy configurations', () => {
  render(<FilterBarComponent {...widget} component={{ ...widget.component, properties: { filters: JSON.stringify([
    { name: 'region', label: 'Region', type: 'select', options: ['North', 'South'] }
  ]) } }} />);
  expect(screen.getByRole('option', { name: 'All' })).not.toBeDisabled();
  expect(screen.getByRole('combobox')).not.toBeRequired();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Visa' } });
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } });
  expect((window as any).appBuilderPageFilters.region).toBe('');
});
