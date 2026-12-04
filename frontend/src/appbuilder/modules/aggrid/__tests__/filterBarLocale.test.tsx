import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { FilterBar } from '../components/FilterBar';

const state = vi.hoisted(() => ({ language: 'pt-BR' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: state.language },
  t: (key: string, options?: any) => key === 'workbench.date' ? (state.language.startsWith('pt') ? 'Data' : 'Date') : options?.defaultValue ?? key }) }));
vi.mock('i18next', () => ({ default: {
  t: (key: string, options?: any) => key === 'workbench.date' ? (state.language.startsWith('pt') ? 'Data' : 'Date') : options?.defaultValue ?? key
} }));
vi.mock('../../../utils/tenants', () => ({ useTenants: () => true, tenantOptions: () => [] }));
afterEach(() => { cleanup(); state.language = 'pt-BR'; });

const props: any = { activeFilters: [{ column: 'created', columnDisplayName: 'Old cached label', value: '2026-01-31',
  type: 'date', source: 'system', filterType: 'equals', operator: 'equals' }],
  columnConfigs: { created: { title: 't:workbench.date' } }, columns: ['created'],
  onRemoveFilter: vi.fn(), onEditFilter: vi.fn(), onClearAll: vi.fn(), enforceRequired: false };

it('re-resolves configured filter labels and date formatting after a language change, without replacing saved filter data', () => {
  const before = JSON.stringify(props.activeFilters);
  const { rerender } = render(<FilterBar {...props} />);
  expect(screen.getByText('Data:')).toBeVisible();
  expect(screen.getByText(/31\/01\/2026/)).toBeVisible();
  state.language = 'en-US'; rerender(<FilterBar {...props} />);
  expect(screen.getByText('Date:')).toBeVisible();
  expect(screen.queryByText('Data:')).toBeNull();
  expect(screen.getByText(/01\/31\/2026/)).toBeVisible();
  expect(JSON.stringify(props.activeFilters)).toBe(before);
});

it('retains an explicit saved label if no template or column label is configured', () => {
  render(<FilterBar {...props} columnConfigs={{}} />);
  expect(screen.getByText('Old cached label:')).toBeVisible();
});

it('formats numeric system and client chips in the current language without changing their stored values', () => {
  const activeFilters = ['system', 'ag-grid'].map((source, index) => ({
    column: `amount_${index}`, columnDisplayName: `Amount ${index}`, type: 'number',
    source, filterType: 'equals', value: 1234.5
  }));
  const before = JSON.stringify(activeFilters);
  const { rerender } = render(<FilterBar {...props} activeFilters={activeFilters as any} />);
  expect(screen.getAllByText('= 1.234,5')).toHaveLength(2);
  state.language = 'en-US';
  rerender(<FilterBar {...props} activeFilters={activeFilters as any} />);
  expect(screen.getAllByText('= 1,234.5')).toHaveLength(2);
  expect(screen.queryByText('= 1.234,5')).toBeNull();
  expect(JSON.stringify(activeFilters)).toBe(before);
});
