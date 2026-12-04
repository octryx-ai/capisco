import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { _resetTenants } from '../../utils/tenants';

// stable objects: the summary recomputes when row, translator or presentation change identity
const state = vi.hoisted(() => ({ source: { row: { ticket_number: 'DEMO-24-1', tenant_id: 24 }, loading: false, error: null, sample: false },
  t: (k: string, o?: any) => o?.defaultValue ?? k, presentation: { formatProfiles: {} } }));
vi.mock('../../hooks/useRecordSource', () => ({ useRecordSource: () => state.source }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: state.t, i18n: { language: 'en' } }) }));
vi.mock('../../utils/usePagePresentation', () => ({ usePagePresentation: () => state.presentation }));
vi.mock('../contentviewtable/contentViewTablePresentation', () => ({ formatValue: async (value: string) => value }));
import { RecordSummaryComponent } from './RecordSummaryComponent';

beforeEach(() => {
  _resetTenants();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => [{ externalKey: '24', name: 'Northwind Ltd' }] })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('shows the tenant by name once the register has loaded, not the bare id', async () => {
  render(<MemoryRouter><RecordSummaryComponent component={{ id: 's', type: 'recordsummary', properties: { fields: JSON.stringify([
    { field: 'ticket_number', label: 'Ticket' }, { field: 'tenant_id', label: 'Tenant', template: '${tenant.tenant_id}' }]) } } as any}
    editMode={false} /></MemoryRouter>);
  expect(await screen.findByText('Northwind Ltd (24)')).toBeInTheDocument();
});
