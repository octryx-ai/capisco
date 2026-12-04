import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SelectComponent } from '../SelectComponent';
import { _resetTenants } from '../../../utils/tenants';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: any) => o?.defaultValue || key }) }));
beforeEach(() => {
  _resetTenants();
  (window as any).appBuilderActionInputs = {};
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => [
    { externalKey: '24', name: 'Northwind Ltd' }, { externalKey: '57', name: 'Contoso Ltd' }] })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('offers the visible tenants by name and hands on the tenant id', async () => {
  render(<SelectComponent component={{ id: 'search-tenant', type: 'select', content: '', properties: {
    label: 'Tenant', stateName: 'searchTenant', optionsSource: 'tenants' } } as any} editMode={false} />);
  const option = await screen.findByRole('option', { name: 'Contoso Ltd' });
  expect(screen.queryByRole('option', { name: '57' })).toBeNull();
  fireEvent.change(screen.getByLabelText('Tenant'), { target: { value: (option as HTMLOptionElement).value } });
  expect((window as any).appBuilderActionInputs.searchTenant).toBe('57');
});
