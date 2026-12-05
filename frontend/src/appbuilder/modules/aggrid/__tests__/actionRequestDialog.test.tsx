import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ActionBar } from '../components/ActionBar';
import { useAppBuilderStore } from '../../../store';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, o?: any) => (o?.defaultValue || key).replace('{{fields}}', o?.fields), i18n: { language: 'en' } })
}));
vi.mock('../../../utils/backend', () => ({ getBackendUrl: () => '', getAuthHeaders: () => ({}) }));

const runPageQuery = vi.fn(async () => []);
const initial = useAppBuilderStore.getState();

beforeEach(() => {
  useAppBuilderStore.setState({
    pageQueries: { team: { name: 'team', sql: 'SELECT 1' } } as any,
    queryStates: { team: { data: [{ login: 'kim', display: 'Kim Lee' }, { login: 'ola', display: 'Ola Berg' }] } } as any,
    runPageQuery
  } as any);
});
afterEach(() => {
  cleanup();
  useAppBuilderStore.setState(initial, true);
  (window as any).appBuilderActionInputs = undefined;
  vi.clearAllMocks();
});

const assign = {
  id: 'assign',
  label: 'Assign',
  workflow: 'Assign record',
  confirmationRequired: true,
  requestFields: JSON.stringify([{ name: 'assignee', label: 'Assignee', type: 'select', optionsQuery: 'team', valueField: 'login', labelField: 'display', mandatory: true }])
};

test('request fields take their options from a page query that runs again when the dialog opens', async () => {
  const onActionClick = vi.fn();
  render(<ActionBar actionButtons={[assign as any]} selectedRows={[{ id: 7 }]} onActionClick={onActionClick} />);
  fireEvent.click(screen.getByRole('button', { name: 'Assign' }));

  const dialog = await screen.findByRole('dialog', { name: 'Assign' });
  expect(runPageQuery).toHaveBeenCalledWith('team', { force: true });
  const select = screen.getByRole('combobox', { name: 'Assignee' }) as HTMLSelectElement;
  expect(Array.from(select.options).map(o => o.text)).toEqual(['Choose...', 'Kim Lee', 'Ola Berg']);
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(dialog).toHaveTextContent('Please fill in: Assignee');
  fireEvent.change(select, { target: { value: 'ola' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

  const confirmation = await screen.findByRole('dialog', { name: 'Confirmation' });
  expect((window as any).appBuilderActionInputs).toEqual({ assignee: 'ola' });
  expect(confirmation).toBeTruthy();
  expect(onActionClick).not.toHaveBeenCalled();
});

test('a cancelled request dialog runs nothing', async () => {
  const onActionClick = vi.fn();
  render(<ActionBar actionButtons={[{ ...assign, confirmationRequired: false } as any]} selectedRows={[{ id: 7 }]} onActionClick={onActionClick} />);
  fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
  await screen.findByRole('dialog');
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(onActionClick).not.toHaveBeenCalled();
});
