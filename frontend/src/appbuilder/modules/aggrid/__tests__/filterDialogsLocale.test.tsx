import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SaveFilterDialog } from '../components/SaveFilterDialog';
import { FilterSetBuilder } from '../components/FilterSetBuilder';

const locale = vi.hoisted(() => ({ language: 'pt-BR' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: locale,
  t: (key: string, options?: any) => options?.defaultValue ?? key }) }));
vi.mock('i18next', () => ({ default: { t: (key: string, options?: any) => options?.defaultValue ?? key } }));
afterEach(() => { cleanup(); locale.language = 'pt-BR'; });

const range = { column: 'created', columnDisplayName: 'Created', type: 'date', filterType: 'inRange',
  value: { from: '2026-01-31', to: '2026-02-05' } };

it('updates the save dialog date range when the language changes and saves unchanged filter values', () => {
  const onSave = vi.fn();
  const props: any = { activeFilters: [range], onSave, onCancel: vi.fn() };
  const before = JSON.stringify(range);
  const { rerender } = render(<SaveFilterDialog {...props} />);
  expect(screen.getByText(/31\/01\/2026.*05\/02\/2026/)).toBeVisible();
  locale.language = 'en-US'; rerender(<SaveFilterDialog {...props} />);
  expect(screen.getByText(/01\/31\/2026.*02\/05\/2026/)).toBeVisible();
  fireEvent.change(screen.getByPlaceholderText('e.g. My most important filters'), { target: { value: 'Review' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(onSave).toHaveBeenCalledOnce();
  expect(onSave.mock.calls[0][0].filters[0].value).toEqual(range.value);
  expect(JSON.stringify(range)).toBe(before);
});

it.each([range, { ...range, filterType: 'equals', value: '2026-01-31' }])(
  'updates stored-view date previews without changing their filters: $filterType', (filter) => {
    const onSave = vi.fn();
    const filterSet: any = { id: 'review', name: 'Review', filters: [filter] };
    const before = JSON.stringify(filterSet);
    const props: any = { filterSet, activeFilters: [], columns: ['created'], columnDataTypes: { created: 'date' }, onSave, onCancel: vi.fn() };
    const { rerender } = render(<FilterSetBuilder {...props} />);
    expect(screen.getByText(/31\/01\/2026/)).toBeVisible();
    locale.language = 'en-US'; rerender(<FilterSetBuilder {...props} />);
    expect(screen.getByText(/01\/31\/2026/)).toBeVisible();
    expect(onSave).not.toHaveBeenCalled();
    expect(JSON.stringify(filterSet)).toBe(before);
  },
);
