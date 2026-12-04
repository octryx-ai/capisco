import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { FilterBar } from '../components/FilterBar';
import type { FilterBarProps } from '../components/FilterBar';
import type { FilterTag } from '../shared/types';

vi.mock('react-i18next', async () => {
  const { mockT } = await import('../../../../__tests__/support/translateMock');
  const { FRENCH_TEXTS } = await import('./frenchTexts');
  const t = mockT(FRENCH_TEXTS);
  return { useTranslation: () => ({ i18n: { language: 'fr', resolvedLanguage: 'fr' }, t }) };
});
vi.mock('../../../utils/tenants', () => ({ useTenants: () => true, tenantOptions: () => [] }));
vi.mock('../../../services/mappingListCache', () => ({
  useMappingItems: (id: string) => (id === 'actions' ? [{ sourceValue: 'review', displayValue: 'In review' }] : [])
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const field = (column: string, value: any = 'example'): FilterTag =>
  ({ column, value, type: 'string', source: 'system', filterType: 'equals', active: true }) as FilterTag;
function fixture(overrides: Partial<FilterBarProps> = {}) {
  const props: FilterBarProps = {
    presentation: 'workspace',
    activeFilters: [field('customer')],
    enforceRequired: false,
    onRemoveFilter: vi.fn(),
    onEditFilter: vi.fn(),
    onClearAll: vi.fn(),
    onLoadData: vi.fn(),
    columns: ['customer', 'amount'],
    columnConfigs: { customer: { title: 'Customer' }, amount: { title: 'Amount' } },
    ...overrides
  };
  return { props, ...render(<FilterBar {...props} />) };
}
test('edits/removes/resets/applies through the table owner, without publishing global query filters', () => {
  (window as any).appBuilderPageFilters = { untouched: 'page-parameter' };
  const { props } = fixture();
  fireEvent.click(screen.getByRole('button', { name: 'Modifier le filtre: Customer' }));
  fireEvent.click(screen.getByRole('button', { name: 'Retirer le filtre: Customer' }));
  fireEvent.click(screen.getByRole('button', { name: 'Réinitialiser' }));
  fireEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
  expect(props.onEditFilter).toHaveBeenCalledExactlyOnceWith('customer');
  expect(props.onRemoveFilter).toHaveBeenCalledExactlyOnceWith('customer');
  expect(props.onClearAll).toHaveBeenCalledTimes(1);
  expect(props.onLoadData).toHaveBeenCalledTimes(1);
  expect((window as any).appBuilderPageFilters).toEqual({ untouched: 'page-parameter' });
  delete (window as any).appBuilderPageFilters;
});
test('many criteria remain applied while only their visible chips are collapsed', () => {
  const activeFilters = Array.from({ length: 30 }, (_, i) => field('field' + i));
  const { props } = fixture({ activeFilters, visibleFilterCount: 4 });
  expect(screen.getAllByRole('button', { name: /^Modifier le filtre:/ })).toHaveLength(4);
  fireEvent.click(screen.getByRole('button', { name: 'Tout afficher (30)' }));
  expect(screen.getAllByRole('button', { name: /^Modifier le filtre:/ })).toHaveLength(30);
  fireEvent.click(screen.getByRole('button', { name: 'Retirer le filtre: field29' }));
  expect(props.onRemoveFilter).toHaveBeenCalledExactlyOnceWith('field29');
  fireEvent.click(screen.getByRole('button', { name: 'Afficher moins' }));
  expect(screen.getAllByRole('button', { name: /^Modifier le filtre:/ })).toHaveLength(4);
  expect(activeFilters).toHaveLength(30);
});
test('relative dates and mapped choices are readable without SQL or raw JSON', () => {
  const { container } = fixture({
    activeFilters: [
      { ...field('time'), type: 'timestamp', value: { type: 'relative', from: { type: 'Last', amount: 7, unit: 'days' }, to: { type: 'Now' } } },
      field('action', 'review')
    ],
    columnConfigs: { time: { title: 'Order time' }, action: { title: 'Recommendation', mappingListId: 'actions' } }
  });
  expect(screen.getByText('7 derniers jours')).toBeVisible();
  expect(screen.getByText('In review')).toBeVisible();
  expect(container).not.toHaveTextContent('NOW()');
  expect(container).not.toHaveTextContent('[object Object]');
});
test('the actual grid comparison and combined conditions take precedence over a raw value', () => {
  fixture({
    activeFilters: [
      { ...field('amount', 160), displayValue: '> 160' },
      { ...field('customer'), displayValue: '(contient Travel OU contient Rail)' }
    ]
  });
  expect(screen.getByText('> 160')).toBeVisible();
  expect(screen.getByText('(contient Travel OU contient Rail)')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Modifier le filtre: Amount' })).toHaveAccessibleDescription('> 160');
  expect(screen.getByRole('button', { name: 'Modifier le filtre: Customer' })).toHaveAccessibleDescription('(contient Travel OU contient Rail)');
});
test('the same allowed-column picker searches aliases and delegates adding to the table dialog', () => {
  const onOpenColumnFilter = vi.fn();
  fixture({ onOpenColumnFilter, columns: ['amount'], columnConfigs: { amount: { title: 'Amount' } } });
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter un filtre' }));
  fireEvent.change(screen.getByTestId('filter-column-picker-search'), { target: { value: 'Amount' } });
  expect(screen.queryByRole('button', { name: 'customer', exact: true })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Amount', exact: true }));
  expect(onOpenColumnFilter).toHaveBeenCalledExactlyOnceWith('amount');
  expect(screen.queryByTestId('aggrid-add-filter-menu')).toBeNull();
});
test('saved view selection and save use the original table callbacks', () => {
  const onTabChange = vi.fn(),
    onSaveCurrentFilters = vi.fn();
  fixture({
    activeTabId: 'mine',
    systemFilterTabs: [
      { id: 'mine', name: 'My view' },
      { id: 'followup', name: 'Follow-up' }
    ] as any,
    onTabChange,
    onSaveCurrentFilters
  });
  fireEvent.change(screen.getByRole('combobox', { name: 'Vue enregistrée' }), { target: { value: 'followup' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la vue' }));
  expect(onTabChange).toHaveBeenCalledExactlyOnceWith('followup');
  expect(onSaveCurrentFilters).toHaveBeenCalledTimes(1);
});
test('saving the default view creates a named private view through the existing table owner', async () => {
  const onCreateTab = vi.fn(),
    onSaveCurrentFilters = vi.fn();
  fixture({
    activeTabId: 'default',
    systemFilterTabs: [{ id: 'default', name: 'Default' }] as any,
    isDefaultTab: id => id === 'default',
    onCreateTab,
    onSaveCurrentFilters
  });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la vue' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Enregistrer la vue' }));
  expect(dialog.getByRole('button', { name: 'Enregistrer la vue' })).toBeDisabled();
  fireEvent.change(dialog.getByRole('textbox', { name: 'Nom de la vue' }), { target: { value: '  My open tickets  ' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Enregistrer la vue' }));
  expect(onCreateTab).toHaveBeenCalledExactlyOnceWith('My open tickets', false);
  expect(onSaveCurrentFilters).not.toHaveBeenCalled();
});
test('save-as prevents overwriting an existing name and cancel leaves filters and views untouched', async () => {
  const onCreateTab = vi.fn(),
    onSaveCurrentFilters = vi.fn();
  fixture({
    activeTabId: 'default',
    systemFilterTabs: [
      { id: 'default', name: 'Default' },
      { id: 'mine', name: 'My tickets' }
    ] as any,
    isDefaultTab: id => id === 'default',
    onCreateTab,
    onSaveCurrentFilters
  });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la vue' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Enregistrer la vue' }));
  fireEvent.change(dialog.getByRole('textbox', { name: 'Nom de la vue' }), { target: { value: ' MY TICKETS ' } });
  expect(dialog.getByRole('alert')).toHaveTextContent('Ce nom est déjà utilisé.');
  expect(dialog.getByRole('button', { name: 'Enregistrer la vue' })).toBeDisabled();
  fireEvent.click(dialog.getByRole('button', { name: 'Annuler' }));
  expect(onCreateTab).not.toHaveBeenCalled();
  expect(onSaveCurrentFilters).not.toHaveBeenCalled();
});
test('field picker supports keyboard navigation from search through active and available fields', () => {
  fixture();
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter un filtre' }));
  const search = screen.getByTestId('filter-column-picker-search');
  const customer = screen.getByRole('button', { name: 'Customer', exact: true });
  const amount = screen.getByRole('button', { name: 'Amount', exact: true });
  fireEvent.keyDown(search, { key: 'ArrowDown' });
  expect(customer).toHaveFocus();
  fireEvent.keyDown(customer, { key: 'ArrowDown' });
  expect(amount).toHaveFocus();
  fireEvent.keyDown(amount, { key: 'Home' });
  expect(customer).toHaveFocus();
  fireEvent.keyDown(customer, { key: 'ArrowUp' });
  expect(search).toHaveFocus();
});
test('empty search can be cleared without exposing fields outside the permitted column list', () => {
  const onOpenColumnFilter = vi.fn();
  fixture({ columns: ['customer'], standardFilters: [{ column: 'admin_secret', required: true }] as any, onOpenColumnFilter });
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter un filtre' }));
  fireEvent.change(screen.getByTestId('filter-column-picker-search'), { target: { value: 'admin_secret' } });
  expect(screen.getByText('Aucun champ correspondant')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'admin_secret', exact: true })).toBeNull();
  fireEvent.click(screen.getByText('Effacer la recherche', { selector: '.apb-field-picker-empty button' }));
  expect(screen.getByTestId('filter-column-picker-search')).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Customer', exact: true }));
  expect(onOpenColumnFilter).toHaveBeenCalledExactlyOnceWith('customer');
});
test('reset restores the current saved view when the table offers that action', () => {
  const onResetFilters = vi.fn(),
    onClearAll = vi.fn();
  fixture({ onResetFilters, onClearAll });
  fireEvent.click(screen.getByRole('button', { name: 'Réinitialiser' }));
  expect(onResetFilters).toHaveBeenCalledTimes(1);
  expect(onClearAll).not.toHaveBeenCalled();
});
test('required criteria gate apply and use the existing all/any contract', () => {
  const standardFilters = [
    { column: 'time', required: true },
    { column: 'tenant', required: true }
  ] as any;
  const { rerender, props } = fixture({ activeFilters: [field('time')], standardFilters, requiredMode: 'all', enforceRequired: true });
  expect(screen.getByRole('button', { name: 'Appliquer' })).toBeDisabled();
  rerender(<FilterBar {...props} requiredMode="any" />);
  expect(screen.getByRole('button', { name: 'Appliquer' })).not.toBeDisabled();
  rerender(<FilterBar {...props} activeFilters={[]} columns={['time']} standardFilters={[{ column: 'time' }] as any} />);
  expect(screen.getByRole('button', { name: 'Appliquer' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter un filtre' }));
  expect(screen.getByRole('button', { name: 'time', exact: true })).toHaveAccessibleDescription('Texte · Obligatoire');
});
test('field hints use the same numeric/reference policy as the filter dialog', () => {
  fixture({
    columns: ['score', 'status', 'explicit'],
    columnDataTypes: { score: 'number', status: 'number', explicit: 'number' },
    columnConfigs: {
      score: { title: 'Rating', format: 'number', mappingListId: 'scores' },
      status: { title: 'Status', format: 'text', mappingListId: 'statuses' },
      explicit: { title: 'Explicit', format: 'number', mappingListId: 'scores', filterInput: 'reference' }
    }
  });
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter un filtre' }));
  expect(screen.getByRole('button', { name: 'Rating', exact: true })).toHaveAttribute('aria-description', 'Nombre');
  expect(screen.getByRole('button', { name: 'Status', exact: true })).toHaveAttribute('aria-description', 'Choix');
  expect(screen.getByRole('button', { name: 'Explicit', exact: true })).toHaveAttribute('aria-description', 'Choix');
});
