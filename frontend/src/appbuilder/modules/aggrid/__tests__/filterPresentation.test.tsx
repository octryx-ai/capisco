import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SystemFilterDialog } from '../components/SystemFilterDialog';
import { filterColumnConfigs, referenceFilterLabel } from '../utils/filterPresentation';

const state = vi.hoisted(() => ({ language: 'fr', items: [{ sourceValue: 'new', displayValue: 't:status.new' }] as any[] }));
const translations: Record<string, Record<string, string>> = {
  fr: { 'status.new': 'Nouveau', 'filter.unit.months': 'mois', 'filter.unit.days': 'jours', 'props.common.yes': 'Oui', 'props.common.no': 'Non' },
  en: { 'status.new': 'New', 'filter.unit.months': 'months', 'filter.unit.days': 'days', 'props.common.yes': 'Yes', 'props.common.no': 'No' }
};
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: state.language },
    t: (key: string, options?: any) => translations[state.language]?.[key] ?? options?.defaultValue ?? key
  })
}));
vi.mock('../../../services/mappingListCache', () => ({ useMappingItems: () => state.items }));
vi.mock('../../../utils/tenants', () => ({ useTenants: () => [], tenantOptions: () => [] }));
afterEach(() => {
  cleanup();
  state.language = 'fr';
  state.items = [{ sourceValue: 'new', displayValue: 't:status.new' }];
});
const textFilter: any = { column: 'status', type: 'string', operator: 'contains', value: 'new', source: 'system' };

it('inherits the live mapping profile without copying it into the local column config', () => {
  const local = { status: { field: 'status', formatProfileId: 'ticket-status' } };
  expect(filterColumnConfigs(local, {}).status.mappingListId).toBeUndefined();
  expect(filterColumnConfigs(local, { 'ticket-status': { mappingListId: '42' } }).status.mappingListId).toBe('42');
  expect(local.status).toEqual({ field: 'status', formatProfileId: 'ticket-status' });
  expect(filterColumnConfigs({ status: { ...local.status, mappingListId: '99' } }, { 'ticket-status': { mappingListId: '42' } }).status.mappingListId).toBe(
    '99'
  );
});

it('translates reference choices on FR→EN and preserves the source value and exact operator', () => {
  const save = vi.fn();
  const { rerender } = render(<SystemFilterDialog filter={textFilter} mappingListId="42" onSave={save} onCancel={() => {}} />);
  expect(screen.getByRole('option', { name: 'Nouveau' })).toHaveValue('new');
  expect(screen.getByRole('combobox')).toHaveValue('new');
  state.language = 'en';
  rerender(<SystemFilterDialog filter={textFilter} mappingListId="42" onSave={save} onCancel={() => {}} />);
  expect(screen.getByRole('option', { name: 'New' })).toHaveValue('new');
  fireEvent.click(screen.getByRole('button', { name: 'OK', exact: true }));
  expect(save.mock.calls[0][0]).toMatchObject({ value: 'new', operator: 'equals' });
});

it('keeps an unloaded reference source as a choice and disables saving an empty value', () => {
  state.items = [];
  const { rerender } = render(<SystemFilterDialog filter={{ ...textFilter, value: '' }} mappingListId="42" onSave={vi.fn()} onCancel={() => {}} />);
  expect(screen.getByRole('combobox')).toBeVisible();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByRole('button', { name: 'OK', exact: true })).toBeDisabled();
  state.items = [{ sourceValue: 'new', displayValue: 't:status.new' }];
  rerender(<SystemFilterDialog filter={{ ...textFilter, value: '' }} mappingListId="42" onSave={vi.fn()} onCancel={() => {}} />);
  expect(screen.getByRole('option', { name: 'Nouveau' })).toBeVisible();
});

it('offers boolean choices and saves false as FALSE-capable data rather than an empty number', () => {
  state.items = [];
  const save = vi.fn();
  render(<SystemFilterDialog filter={{ ...textFilter, column: 'is_open', type: 'boolean', value: true }} onSave={save} onCancel={() => {}} />);
  expect(screen.queryByRole('spinbutton')).toBeNull();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'false' } });
  expect(screen.getByRole('option', { name: 'Non' })).toHaveValue('false');
  expect(screen.getByRole('button', { name: 'OK', exact: true })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'OK', exact: true }));
  expect(save.mock.calls[0][0]).toMatchObject({ value: false, operator: 'equals' });
  expect(save.mock.calls[0][0].label).toContain('false');
});

it('translates both relative-period units while preserving SQL unit identifiers', () => {
  state.items = [];
  const filter = {
    ...textFilter,
    column: 'createdon',
    type: 'timestamp',
    value: { type: 'relative', from: { type: 'Last', amount: 6, unit: 'months' }, to: { type: 'Last', amount: 3, unit: 'days' } }
  };
  const save = vi.fn();
  const { rerender } = render(<SystemFilterDialog filter={filter} onSave={save} onCancel={() => {}} />);
  expect(screen.getAllByRole('option', { name: 'mois' })).toHaveLength(2);
  expect(screen.getAllByRole('option', { name: 'jours' })).toHaveLength(2);
  state.language = 'en';
  rerender(<SystemFilterDialog filter={filter} onSave={save} onCancel={() => {}} />);
  expect(screen.queryByRole('option', { name: 'mois' })).toBeNull();
  expect(screen.getAllByRole('option', { name: 'months' })).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'OK', exact: true }));
  expect(save.mock.calls[0][0].value).toMatchObject({ from: { unit: 'months', amount: 6 }, to: { unit: 'days', amount: 3 } });
});

it('keeps zero source values and prefers maintained plain text over an image display', () => {
  const t = (key: string) => (key === 'status.new' ? 'Nouveau' : key);
  expect(referenceFilterLabel({ sourceValue: 0 }, t)).toBe('0');
  expect(referenceFilterLabel({ sourceValue: 'new', textValue: 't:status.new', displayValue: '<svg />' }, t)).toBe('Nouveau');
});

it('keeps reference-colored scores numeric and saves a zero-based range as numbers', () => {
  const save = vi.fn();
  render(
    <SystemFilterDialog
      filter={{ ...textFilter, column: 'score', type: 'number', operator: 'between', value: { from: 0, to: 0 } }}
      mappingListId="42"
      columnConfig={{ field: 'score', format: 'number' }}
      onSave={save}
      onCancel={() => {}}
    />
  );
  expect(screen.getAllByRole('spinbutton')).toHaveLength(2);
  expect(screen.queryByRole('option', { name: 'Nouveau' })).toBeNull();
  fireEvent.change(screen.getByRole('spinbutton', { name: 'To' }), { target: { value: '0.75' } });
  fireEvent.click(screen.getByRole('button', { name: 'OK', exact: true }));
  expect(save.mock.calls[0][0]).toMatchObject({ operator: 'between', filterType: 'inRange', value: { from: 0, to: 0.75 }, label: 'score: 0 – 0.75' });
});

it('rejects empty and reversed numeric ranges rather than silently turning them into zero', () => {
  const save = vi.fn();
  render(
    <SystemFilterDialog
      filter={{ ...textFilter, column: 'score', type: 'number', operator: 'equals', value: '' }}
      mappingListId="42"
      onSave={save}
      onCancel={() => {}}
    />
  );
  const ok = screen.getByRole('button', { name: 'OK', exact: true });
  expect(ok).toBeDisabled();
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '-1.5' } });
  expect(ok).toBeEnabled();
  fireEvent.change(screen.getByRole('combobox', { name: 'Operator' }), { target: { value: 'between' } });
  expect(ok).toBeDisabled();
  fireEvent.change(screen.getByRole('spinbutton', { name: 'To' }), { target: { value: '-2' } });
  expect(ok).toBeDisabled();
  expect(screen.getByRole('alert')).toBeVisible();
  fireEvent.change(screen.getByRole('spinbutton', { name: 'To' }), { target: { value: '0' } });
  expect(ok).toBeEnabled();
  fireEvent.click(ok);
  expect(save.mock.calls[0][0].value).toEqual({ from: -1.5, to: 0 });
});

it.each(['not_equals', 'less_than', 'greater_than'])('preserves the numeric %s operator and decimals on reopen', operator => {
  const save = vi.fn();
  render(
    <SystemFilterDialog
      filter={{ ...textFilter, column: 'score', type: 'number', operator, value: 0.25 }}
      mappingListId="42"
      onSave={save}
      onCancel={() => {}}
    />
  );
  expect(screen.getByRole('combobox', { name: 'Operator' })).toHaveValue(operator);
  expect(screen.getByRole('spinbutton')).toHaveValue(0.25);
  fireEvent.click(screen.getByRole('button', { name: 'OK', exact: true }));
  expect(save.mock.calls[0][0]).toMatchObject({ operator, value: 0.25 });
});

it('allows explicit reference choices for numeric categories, but explicit values override a text renderer', () => {
  state.items = [{ sourceValue: 0, displayValue: 't:status.new' }];
  const save = vi.fn();
  const filter = { ...textFilter, column: 'status', type: 'number', operator: 'equals', value: 0 };
  const view = render(<SystemFilterDialog filter={filter} mappingListId="42" filterInput="reference" onSave={save} onCancel={() => {}} />);
  expect(screen.getByRole('combobox', { name: 'status' })).toHaveValue('0');
  expect(screen.getByRole('option', { name: 'Nouveau' })).toHaveValue('0');
  view.unmount();
  render(
    <SystemFilterDialog
      filter={filter}
      mappingListId="42"
      filterInput="value"
      columnConfig={{ field: 'status', format: 'text' }}
      onSave={save}
      onCancel={() => {}}
    />
  );
  expect(screen.getByRole('spinbutton')).toHaveValue(0);
});
