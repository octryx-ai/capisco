import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, it, expect, vi } from 'vitest';
const state = vi.hoisted(() => ({
  t: (key: string) => key,
  presentation: { formatProfiles: {} },
  row: { reference: 'Asset A', tenant: 1, key: 'asset-key' } as Record<string, unknown>
}));
vi.mock('../../hooks/useRecordSource', () => ({ useRecordSource: () => ({ row: state.row, loading: false, error: null, sample: false }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: state.t, i18n: { language: 'en' } }) }));
vi.mock('../../utils/usePagePresentation', () => ({ usePagePresentation: () => state.presentation }));
vi.mock('../contentviewtable/contentViewTablePresentation', () => ({ formatValue: async (value: string) => value }));
import { RecordSummaryComponent, externalHref } from './RecordSummaryComponent';
afterEach(cleanup);
const component: any = {
  id: 'identity',
  type: 'recordsummary',
  properties: {
    fields: JSON.stringify([
      {
        field: 'reference',
        label: 'Reference',
        link: { pageId: 134, params: { tenant_id: 'tenant', entity_key: 'key' }, requiredParams: ['tenant_id', 'entity_key'] }
      }
    ])
  }
};
describe('record summary complete-context links', () => {
  it('keeps incomplete identity context as plain text', async () => {
    state.row = { reference: 'Asset A', tenant: ' ', key: 'asset-key' };
    render(
      <MemoryRouter>
        <RecordSummaryComponent component={component} editMode={false} />
      </MemoryRouter>
    );
    await screen.findByText('Asset A');
    expect(screen.queryByRole('link')).toBeNull();
  });
  it('preserves complete original identity context', async () => {
    state.row = { reference: 'Asset A', tenant: 1, key: 'asset-key' };
    render(
      <MemoryRouter>
        <RecordSummaryComponent component={component} editMode={false} />
      </MemoryRouter>
    );
    const link = await screen.findByRole('link', { name: 'Asset A' });
    expect(link.getAttribute('href')).toBe('/appbuilder/134/view?tenant_id=1&entity_key=asset-key');
  });
  it('displays a business reference while navigation keeps the original key', async () => {
    state.row = { reference: '00000000-0000-4000-8000-000000000002', tenant: 1, key: 'asset-key', ticket_number: 'DEMO-1-000000001' };
    const readable = {
      ...component,
      properties: {
        fields: JSON.stringify([
          {
            field: 'reference',
            label: 'Ticket',
            template: '${ticket_number}',
            link: {
              pageId: 134,
              params: { tenant_id: 'tenant', entity_key: 'key' },
              requiredParams: ['tenant_id', 'entity_key'],
              labelField: 'ticket_number',
              label: 'Open ticket'
            }
          }
        ])
      }
    };
    render(
      <MemoryRouter>
        <RecordSummaryComponent component={readable} editMode={false} />
      </MemoryRouter>
    );
    const link = await screen.findByRole('link', { name: 'DEMO-1-000000001' });
    expect(link.getAttribute('href')).toBe('/appbuilder/134/view?tenant_id=1&entity_key=asset-key');
    expect(screen.queryByText(state.row.reference as string)).toBeNull();
  });
  it('does not reveal a UUID when the readable field or complete link context is missing', async () => {
    const uuid = '00000000-0000-4000-8000-000000000002';
    state.row = { reference: uuid, tenant: null, key: 'asset-key' };
    const readable = {
      ...component,
      properties: {
        fields: JSON.stringify([
          {
            field: 'reference',
            label: 'Ticket',
            template: '${ticket_number}',
            link: {
              pageId: 134,
              params: { tenant_id: 'tenant', entity_key: 'key' },
              requiredParams: ['tenant_id', 'entity_key'],
              labelField: 'ticket_number',
              label: 'Open ticket'
            }
          }
        ])
      }
    };
    render(
      <MemoryRouter>
        <RecordSummaryComponent component={readable} editMode={false} />
      </MemoryRouter>
    );
    await screen.findByText('—');
    expect(screen.queryByText(uuid)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('record summary phone link', () => {
  it('renders a value with tel:${value} as a link that dials the number', async () => {
    state.row = { phone: '+1 555 555 0100' };
    const phone: any = {
      id: 'phones',
      type: 'recordsummary',
      properties: { fields: JSON.stringify([{ field: 'phone', label: 'Phone', hrefTemplate: 'tel:${value}', copyable: true }]) }
    };
    render(
      <MemoryRouter>
        <RecordSummaryComponent component={phone} editMode={false} />
      </MemoryRouter>
    );
    const link = await screen.findByRole('link', { name: '+1 555 555 0100' });
    expect(link.getAttribute('href')).toBe('tel:+15555550100');
    expect(link.getAttribute('target')).toBeNull();
  });
});

describe('externalHref', () => {
  it('dials a phone number and refuses other schemes', () => {
    expect(externalHref('tel:{{value}}', '+1 555 010 01 01')).toBe('tel:+15550100101');
    expect(externalHref('mailto:{{value}}', 'a@example.com')).toBe('mailto:a%40example.com');
    expect(externalHref('javascript:{{value}}', 'alert(1)')).toBeNull();
    expect(externalHref('tel:{{value}}', '')).toBeNull();
  });
});
