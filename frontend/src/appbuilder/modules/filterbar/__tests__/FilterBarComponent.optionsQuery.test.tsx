import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { FilterBarComponent } from '../FilterBarComponent';
import { useAppBuilderStore } from '../../../store';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o?: any) => o?.defaultValue ?? _k }) }));
vi.mock('../../../utils/tenants', () => ({ useTenants: () => false, tenantOptions: () => [], tenantError: () => null }));

const bar = (filter: Record<string, unknown>) =>
  ({ component: { id: 'bar', type: 'filterbar', content: '', properties: { filters: JSON.stringify([filter]) } }, editMode: false }) as any;

const setRows = (name: string, data: unknown[]) =>
  act(() => useAppBuilderStore.setState(s => ({ queryStates: { ...s.queryStates, [name]: { data, isLoading: false } as any } })));

afterEach(() => {
  cleanup();
  useAppBuilderStore.setState({ queryStates: {} });
  delete (window as any).appBuilderPageFilters;
});

test('a select filter takes its options from the named page query and follows its reload', () => {
  render(<FilterBarComponent {...bar({ name: 'site', type: 'select', optionsQuery: 'sites', valueField: 'site_id', labelField: 'site_name' })} />);
  expect(screen.queryByRole('option', { name: 'North' })).toBeNull();

  setRows('sites', [{ site_id: 1, site_name: 'North' }, { site_id: 2, site_name: 'South' }]);
  expect((screen.getByRole('option', { name: 'North' }) as HTMLOptionElement).value).toBe('1');
  expect((screen.getByRole('option', { name: 'South' }) as HTMLOptionElement).value).toBe('2');

  setRows('sites', [{ site_id: 3, site_name: 'East' }]);
  expect(screen.getByRole('option', { name: 'East' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'North' })).toBeNull();
});

test('without field names the first column is the value and the second the label', () => {
  setRows('lines', [{ code: 'L1', title: 'Line one' }]);
  render(<FilterBarComponent {...bar({ name: 'line', type: 'select', optionsQuery: 'lines' })} />);
  expect((screen.getByRole('option', { name: 'Line one' }) as HTMLOptionElement).value).toBe('L1');
});
