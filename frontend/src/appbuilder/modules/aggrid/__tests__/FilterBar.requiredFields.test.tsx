import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FilterBar, type FilterBarProps } from '../components/FilterBar';
import type { ColumnFilter, FilterTag } from '../shared/types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en', resolvedLanguage: 'en' },
    t: (key: string, options?: Record<string, unknown>) => String(options?.defaultValue ?? key)
      .replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options?.[name] ?? '')),
  }),
}));
vi.mock('../../../utils/tenants', () => ({ useTenants: () => true, tenantOptions: () => [] }));
vi.mock('../../../services/mappingListCache', () => ({ useMappingItems: () => [] }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const active = (column: string, source: FilterTag['source'] = 'system'): FilterTag =>
  ({ column, source, value: 'example', type: 'string', filterType: 'equals', active: true });
const template = (column: string, flags: Partial<ColumnFilter> = {}): ColumnFilter =>
  ({ column, ...flags } as ColumnFilter);
const titles: Record<string, string> = { occurred_at: 'Observed time', owner_id: 'Owner', archived: 'Archived' };

function fixture(presentation: FilterBarProps['presentation'], overrides: Partial<FilterBarProps> = {}) {
  const props: FilterBarProps = {
    presentation, activeFilters: [], columns: ['archived', 'owner_id', 'occurred_at'],
    columnConfigs: Object.fromEntries(Object.entries(titles).map(([column, title]) => [column, { title }])),
    onRemoveFilter: vi.fn(), onEditFilter: vi.fn(), onClearAll: vi.fn(),
    onLoadData: vi.fn(), onOpenColumnFilter: vi.fn(), ...overrides,
  };
  return { props, ...render(<FilterBar {...props} />) };
}
const applyButton = (presentation: FilterBarProps['presentation']) => screen.getByRole('button', {
  name: presentation === 'workspace' ? 'Apply' : 'Load data with system filters',
});
const openPicker = () => fireEvent.click(screen.getByTestId('filter-add-toggle'));
const fieldButton = (column: string) => screen.getByRole('button', { name: titles[column], exact: true });
const expectRequired = (column: string, required: boolean) => {
  if (required) expect(fieldButton(column)).toHaveAccessibleDescription(/mandatory|Required/);
  else expect(fieldButton(column)).not.toHaveAccessibleDescription(/mandatory|Required/);
};

describe.each([undefined, 'workspace'] as const)('required filter contract (%s)', presentation => {
  it('marks legacy enabled templates consistently and ignores a disabled explicit requirement', () => {
    fixture(presentation, { standardFilters: [template('occurred_at'), template('owner_id'),
      template('archived', { required: true, enabled: false })],
    activeFilters: [active('occurred_at', 'ag-grid')] });
    expect(applyButton(presentation)).toBeDisabled();
    openPicker();
    expectRequired('occurred_at', true); expectRequired('owner_id', true); expectRequired('archived', false);
  });

  it('uses the explicit enabled subset instead of requiring every configured field', () => {
    fixture(presentation, { standardFilters: [template('occurred_at', { required: true }),
      template('owner_id'), template('archived', { required: true, enabled: false })] });
    expect(applyButton(presentation)).toBeDisabled();
    openPicker();
    expectRequired('occurred_at', true); expectRequired('owner_id', false); expectRequired('archived', false);
  });

  it('does not mark or block optional templates when legacy enforcement is disabled', () => {
    fixture(presentation, { enforceRequired: false,
      standardFilters: [template('occurred_at'), template('owner_id'), template('archived', { enabled: false })] });
    expect(applyButton(presentation)).not.toBeDisabled();
    openPicker();
    Object.keys(titles).forEach(column => expectRequired(column, false));
  });

  it('preserves explicit required fields when only the legacy fallback is disabled', () => {
    fixture(presentation, { enforceRequired: false, standardFilters: [template('occurred_at', { required: true }),
      template('owner_id'), template('archived', { required: true, enabled: false })] });
    expect(applyButton(presentation)).toBeDisabled();
    openPicker();
    expectRequired('occurred_at', true); expectRequired('owner_id', false); expectRequired('archived', false);
  });

  it('allows loading when all configured templates are disabled', () => {
    fixture(presentation, { standardFilters: [template('occurred_at', { required: true, enabled: false }),
      template('owner_id', { enabled: false })] });
    expect(applyButton(presentation)).not.toBeDisabled();
    openPicker();
    Object.keys(titles).forEach(column => expectRequired(column, false));
  });

  it('uses all/any requirements and accepts an active client-side condition on the same field', () => {
    const { props, rerender } = fixture(presentation, { requiredMode: 'any',
      standardFilters: [template('occurred_at'), template('owner_id')],
      activeFilters: [active('occurred_at', 'ag-grid')] });
    expect(applyButton(presentation)).not.toBeDisabled();
    rerender(<FilterBar {...props} requiredMode="all" />);
    expect(applyButton(presentation)).toBeDisabled();
    rerender(<FilterBar {...props} requiredMode="any" activeFilters={[]} />);
    expect(applyButton(presentation)).toBeDisabled();
  });
});

it('the classic missing-field action opens only the unsatisfied field, with its configured display name', () => {
  const onOpenColumnFilter = vi.fn();
  fixture(undefined, { standardFilters: [template('occurred_at'), template('owner_id')],
    activeFilters: [active('occurred_at', 'ag-grid')], onOpenColumnFilter });
  fireEvent.click(screen.getByRole('button', { name: 'Owner (mandatory)' }));
  expect(onOpenColumnFilter).toHaveBeenCalledExactlyOnceWith('owner_id');
  expect(screen.queryByRole('button', { name: 'Observed time (mandatory)' })).toBeNull();
});
