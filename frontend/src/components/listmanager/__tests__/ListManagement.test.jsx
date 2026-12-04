import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

vi.mock('react-router-dom', () => ({ useOutletContext: () => ({}) }));
vi.mock('../../../hooks/useDynamicTranslation', () => ({
  default: () => ({ translate: (_k, fallback) => fallback }),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_k, o) => (o && o.defaultValue) || _k }),
}));
vi.mock('../../../context/ConfirmContext', () => ({ useConfirm: () => async () => false }));
vi.mock('../../../services/listManagementService', () => ({
  listManagementService: {
    getAllTenants: vi.fn(async () => [{ id: 1, name: 'host', displayName: 'Host', level: 0 }]),
    getListDefinitions: vi.fn(async () => ({
      content: [{ id: 5, name: 'Product Allowlist', uniqueIdentifier: 'RLM-SKU-1', status: 'ACTIVE', entryCount: 0, columnCount: 2 }],
      totalElements: 1, totalPages: 1,
    })),
    getColumnDefinitions: vi.fn(async () => [{ id: 1, columnName: 'sku', columnType: 'VARCHAR' }]),
    getListEntries: vi.fn(async () => ({ content: [], totalElements: 0, totalPages: 0 })),
    getEntryStatusOptions: () => [],
    formatColumnValue: (v) => v,
  },
}));

import ListManagement from '../ListManagement';

it('starts on the definitions, opens a list in place and goes back by the breadcrumb', async () => {
  render(<ListManagement />);
  expect(await screen.findByRole('heading', { level: 1, name: 'List Management' })).toBeInTheDocument();
  // No tab that sits disabled until a list was picked.
  expect(screen.queryByRole('tab')).toBeNull();
  expect(screen.getByLabelText('Tenant')).toHaveValue('host');

  const row = (await screen.findByText('Product Allowlist')).closest('tr');
  fireEvent.click(row.querySelector('td:nth-child(3)'));

  expect(await screen.findByRole('heading', { level: 1, name: 'Product Allowlist' })).toBeInTheDocument();
  expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toHaveTextContent('Lists');
  expect(screen.getByLabelText('Tenant')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Lists' }));
  await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'List Management' })).toBeInTheDocument());
});
