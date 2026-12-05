import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { settleResponses } from '../../../../testing/settleResponses';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../../../services/api', () => ({ default: { get: (...a) => get(...a), post: (...a) => post(...a) } }));
vi.mock('../../../../appbuilder/utils/backend', () => ({ getBackendUrl: () => '' }));
// The English default with its placeholders filled, as i18next does once it is set up.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, o = {}) => String(o.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_, k) => String(o[k] ?? ''))
  })
}));

import WorkbenchPage from '../WorkbenchPage';

beforeEach(() => {
  get.mockReset();
  post.mockReset();
  get.mockImplementation(url => {
    if (url === '/api/datasources') return Promise.resolve({ data: [{ id: 1, name: 'crm-customer', sourceType: 'DATABASE' }] });
    if (url === '/api/workbench/pools')
      return Promise.resolve({
        data: {
          message: '1 pool open',
          pools: [{ dataSourceId: 1, reading: '16 of 16 free', waiting: 0 }]
        }
      });
    if (url === '/api/workbench/1/tables') return Promise.resolve({ data: [{ name: 'accounts', kind: 'table', approx_rows: 3998 }] });
    return Promise.reject(new Error(`unexpected ${url}`));
  });
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <WorkbenchPage />
    </MemoryRouter>
  );

it('starts in the compact header with the source picker and a calm empty state', async () => {
  renderPage();
  expect(screen.getByRole('heading', { level: 1, name: 'Dataset workbench' })).toBeInTheDocument();
  const picker = screen.getByLabelText('Data source');
  expect(picker.closest('.cx-header__controls')).not.toBeNull();
  expect(screen.getByText('No data source picked')).toBeInTheDocument();
  expect(await screen.findByText('1 pools open')).toHaveAttribute('title', expect.stringContaining('ds1: 16 of 16 free'));
});

it('picks a source, lists its tables and runs a read statement into a table card', async () => {
  post.mockResolvedValue({ data: { columns: ['one'], rows: [{ one: 1 }, { one: null }], message: '2 rows in 3 ms.', truncated: false } });
  renderPage();
  await screen.findByRole('option', { name: /crm-customer/ });
  fireEvent.change(screen.getByLabelText('Data source'), { target: { value: '1' } });
  expect(await screen.findByText('accounts')).toBeInTheDocument();
  expect(screen.getByText('Pool: 16 of 16 free')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Statement'), { target: { value: 'SELECT 1 AS one' } });
  fireEvent.click(screen.getByRole('button', { name: /^Run/ }));
  await waitFor(() => expect(post).toHaveBeenCalledWith('/api/workbench/1/query', { sql: 'SELECT 1 AS one', limit: 200 }));
  expect(await screen.findByText('2 rows in 3 ms.')).toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: 'one' }).closest('table')).toHaveClass('cx-table');
  expect(screen.getByText('null')).toHaveClass('query-workbench-null');
});

describe('plans follow the engine of the picked source', () => {
  const withEngine = engine => {
    const base = get.getMockImplementation();
    get.mockImplementation(url => (url === '/api/workbench/1/engine' ? Promise.resolve({ data: engine }) : base(url)));
  };
  const pickAndType = async () => {
    renderPage();
    await screen.findByRole('option', { name: /crm-customer/ });
    fireEvent.change(screen.getByLabelText('Data source'), { target: { value: '1' } });
    await screen.findByText('accounts');
    fireEvent.change(screen.getByLabelText('Statement'), { target: { value: 'SELECT 1' } });
  };

  it('ClickHouse: "Plan, measured" is off with the reason, the plan shows its engine', async () => {
    withEngine({ engine: 'ClickHouse', plannable: true, measurable: false });
    post.mockResolvedValue({
      data: { engine: 'ClickHouse', measurable: false, plan: ['Expression', '  ReadFromMergeTree (db.t)'], tookMs: 4, message: 'ClickHouse plan' }
    });
    await pickAndType();
    const measured = screen.getByRole('button', { name: 'Plan, measured' });
    await waitFor(() => expect(measured).toBeDisabled());
    expect(measured).toHaveAttribute('title', expect.stringContaining('ClickHouse has no measured plan'));

    const planButton = screen.getByRole('button', { name: /^Plan$/ });
    expect(planButton).toBeEnabled();
    fireEvent.click(planButton);
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/workbench/1/explain', { sql: 'SELECT 1' }, { params: { analyse: false } }));
    expect(await screen.findByTestId('wb-plan-engine')).toHaveTextContent('ClickHouse');
  });

  it('PostgreSQL: both plan buttons stay on', async () => {
    withEngine({ engine: 'PostgreSQL', plannable: true, measurable: true });
    await pickAndType();
    await waitFor(() => expect(get).toHaveBeenCalledWith('/api/workbench/1/engine'));
    await settleResponses();
    expect(screen.getByRole('button', { name: 'Plan, measured' })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^Plan$/ })).toBeEnabled();
  });

  it('A source without plans: both plan buttons are off', async () => {
    withEngine({ engine: null, plannable: false, measurable: false });
    await pickAndType();
    await waitFor(() => expect(screen.getByRole('button', { name: /^Plan$/ })).toBeDisabled());
    expect(screen.getByRole('button', { name: 'Plan, measured' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Plan$/ })).toHaveAttribute('title', 'This data source cannot show a query plan.');
  });
});
