import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ColumnsSection } from '../properties/sections/ColumnsSection';
const auth = vi.hoisted(() => ({
  getBackendUrl: () => '',
  getApiHeaders: () => ({}),
  user: { roles: ['ADMIN'] },
  hasRole: (role: string) => role === 'ADMIN'
}));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../services/MappingListService', () => ({ default: { getAllMappingLists: vi.fn().mockResolvedValue([]) }, setAuthContext: vi.fn() }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => ({ formatProfiles: {} }) }));
it('lets an administrator explicitly expose a legacy hidden column as optional without changing other configuration', async () => {
  const change = vi.fn();
  const original = { customer: { field: 'customer', hidden: true, visibleRoles: 'USER', width: '277', future: 'retain' } };
  await act(async () => {
    render(
      <ColumnsSection
        component={{ id: 'fixture', properties: { columnConfigs: JSON.stringify(original) } }}
        containerId="fixture"
        onUpdateComponent={change}
        fetchColumns={vi.fn()}
        isLoadingColumns={false}
        columnError={null}
        columns={['customer']}
        columnDataTypes={{ customer: 'string' }}
        activeColumnConfig="customer"
        setActiveColumnConfig={vi.fn()}
      />
    );
  });
  const choices = screen.getByRole('combobox', { name: /End-user columns/ });
  expect(choices).toHaveValue('internal');
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(choices, { target: { value: 'optional' } });
  expect(JSON.parse(change.mock.calls.at(-1)[2].properties.columnConfigs).customer).toEqual({ ...original.customer, audience: 'optional' });
  fireEvent.change(choices, { target: { value: 'default' } });
  expect(JSON.parse(change.mock.calls.at(-1)[2].properties.columnConfigs).customer).toEqual({ ...original.customer, hidden: false, audience: 'default' });
});
