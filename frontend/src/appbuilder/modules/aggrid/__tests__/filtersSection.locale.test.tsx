import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { FiltersSection } from '../properties/sections/FiltersSection';
const state = vi.hoisted(() => ({ language: 'fr' }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options: any = {}) =>
      (
        ({
          fr: {
            'column.priority': 'Priorité',
            'column.created': 'Créé',
            'props.filters.searchColumns': 'Rechercher des colonnes',
            'props.filterOp.equals': 'Est égal à',
            'props.filterOp.after': 'Après'
          },
          en: {
            'column.priority': 'Priority',
            'column.created': 'Created',
            'props.filters.searchColumns': 'Search columns',
            'props.filterOp.equals': 'Is equal to',
            'props.filterOp.after': 'After'
          }
        }) as any
      )[state.language]?.[key] ??
      options.defaultValue ??
      key
  })
}));
afterEach(() => (state.language = 'fr'));
it('translates eligible fields and searches translated labels while preserving stored source IDs', () => {
  const update = vi.fn();
  const props = {
    component: { id: 'grid', properties: {} },
    containerId: 'parent',
    onUpdateComponent: update,
    columns: ['importance', 'createdon'],
    columnConfigs: { importance: { title: 't:column.priority' }, createdon: { title: 't:column.created' } },
    columnDataTypes: { importance: 'number', createdon: 'timestamp' }
  };
  const { rerender } = render(<FiltersSection {...props} />);
  expect(screen.getByRole('checkbox', { name: 'Priorité' })).toBeVisible();
  fireEvent.change(screen.getByRole('searchbox', { name: 'Rechercher des colonnes' }), { target: { value: 'Priorité' } });
  expect(screen.queryByRole('checkbox', { name: 'Créé' })).toBeNull();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Priorité' }));
  const written = JSON.parse(update.mock.calls[0][2].properties.columnConfigs);
  expect(written.importance).toEqual({ title: 't:column.priority', allowFilter: false });
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
  state.language = 'en';
  rerender(<FiltersSection {...props} />);
  expect(screen.getByRole('checkbox', { name: 'Priority' })).toBeVisible();
  expect(screen.getByRole('checkbox', { name: 'Created' })).toBeVisible();
  expect(screen.getByRole('searchbox', { name: 'Search columns' })).toBeVisible();
  expect(update).toHaveBeenCalledOnce();
});

it('localizes configured operators and shows zero without rewriting stored filter IDs, flags or values', () => {
  const update = vi.fn(),
    filters = [{ column: 'importance', operator: 'equals', value: 0, enabled: true, required: true, label: 't:column.priority' }];
  const props = {
    component: { id: 'grid', properties: { filters: JSON.stringify(filters), dataset: '67' } },
    containerId: 'parent',
    onUpdateComponent: update,
    columns: ['importance'],
    columnConfigs: { importance: { title: 't:column.priority' } },
    columnDataTypes: { importance: 'number' }
  };
  const page = render(<FiltersSection {...props} />);
  let row = within(page.container.querySelector('.apb-standard-filter')! as HTMLElement);
  expect(row.getByText('Est égal à')).toBeVisible();
  expect(row.getByText('0', { exact: true })).toBeVisible();
  expect(row.queryByText('equals', { exact: true })).toBeNull();
  expect(update).not.toHaveBeenCalled();
  state.language = 'en';
  page.rerender(<FiltersSection {...props} />);
  row = within(page.container.querySelector('.apb-standard-filter')! as HTMLElement);
  expect(row.getByText('Is equal to')).toBeVisible();
  fireEvent.change(row.getByRole('textbox'), { target: { value: 'My priority' } });
  const saved = update.mock.calls.at(-1)![2].properties;
  expect(saved.dataset).toBe('67');
  expect(JSON.parse(saved.filters)).toEqual([{ ...filters[0], label: 'My priority' }]);
});
