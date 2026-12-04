import { render, screen, fireEvent } from '@testing-library/react';
import { DerivedQueryEditor } from '../DerivedQueryEditor';
vi.mock('react-i18next', async () => {
  const { mockT } = await import('../../../../__tests__/support/translateMock');
  const t = mockT();
  return { useTranslation: () => ({ t, i18n: { language: 'en', resolvedLanguage: 'en' } }) };
});
const query = { name: 'child', datasetId: 1, sql: '', derive: { from: 'parent', where: { kind: 'kpi' }, columns: { value: 'orders' } } };
const queries = [query, { name: 'parent', datasetId: 1, sql: 'SELECT 1' }];
it('shows the configured source and saves literal filters and explicit columns', () => {
  const onChange = vi.fn();
  render(<DerivedQueryEditor query={query} queries={queries} onChange={onChange} />);
  expect(screen.getByRole('combobox', { name: 'Source query' })).toHaveValue('parent');
  fireEvent.change(screen.getByRole('textbox', { name: 'Exact row filter (JSON)' }), { target: { value: '{"kind":"rows"}' } });
  fireEvent.blur(screen.getByRole('textbox', { name: 'Exact row filter (JSON)' }));
  expect(onChange).toHaveBeenLastCalledWith({ ...query.derive, where: { kind: 'rows' } });
});
it('rejects nested filter objects and invalid column maps without changing a definition', () => {
  const onChange = vi.fn();
  render(<DerivedQueryEditor query={query} queries={queries} onChange={onChange} />);
  const input = screen.getByRole('textbox', { name: 'Output column → source column (JSON)' });
  fireEvent.change(input, { target: { value: '{"value":{"code":"unsafe"}}' } });
  fireEvent.blur(input);
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(onChange).not.toHaveBeenCalled();
});
it('can return to SQL mode without evaluating input and excludes its own source', () => {
  const onChange = vi.fn();
  render(<DerivedQueryEditor query={query} queries={queries} onChange={onChange} />);
  expect(screen.queryByRole('option', { name: 'child' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox', { name: 'Source query' }), { target: { value: '' } });
  expect(onChange).toHaveBeenCalledWith(undefined);
});
