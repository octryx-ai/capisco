import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { RecordSummaryComponent } from '../recordsummary/RecordSummaryComponent';

// Set the real runtime base before imports: the former appUrl(Link.to) code
// must fail this test rather than silently passing with an empty base.
vi.hoisted(() => {
  (window as Window & { __APP_BASE_PATH__?: string }).__APP_BASE_PATH__ = '/capisco';
});

const translations = vi.hoisted(() => ({
  t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue || key
}));
vi.mock('react-i18next', () => ({ useTranslation: () => translations }));
const source = vi.hoisted(() => ({
  row: {
    order_id: 'ORD & 42',
    clientid: '67',
    filter_timestamp_utc: '2026-10-10T12:34:56Z',
    detail_uuid: null,
    masked_account: '**** 1234',
    private_account: '1234567890121234'
  },
  loading: false,
  error: null,
  emptyText: 'No record'
}));
vi.mock('../../hooks/useRecordSource', () => ({ useRecordSource: () => source }));

function Destination() {
  const location = useLocation();
  return (
    <output data-testid="destination">
      {location.pathname}
      {location.search}
    </output>
  );
}

test.each(['', '/capisco'])('summary link navigates with basename "%s" exactly once and preserves compound keys', async basename => {
  const params = new URLSearchParams({
    order_ref: 'ORD & 42',
    order_tenant_id: '67',
    timestamp_utc: '2026-10-10T12:34:56Z'
  });
  const route = `/appbuilder/101/view?${params}`;
  render(
    <MemoryRouter basename={basename || undefined} initialEntries={[`${basename}/appbuilder/90/view`]}>
      <Routes>
        <Route
          path="/appbuilder/90/view"
          element={
            <RecordSummaryComponent
              component={{
                id: 'summary',
                type: 'recordsummary',
                content: 'Order',
                properties: {
                  fields: JSON.stringify([
                    {
                      field: 'order_id',
                      label: 'Order',
                      link: {
                        pageId: 101,
                        label: 'Open order',
                        params: {
                          order_ref: 'order_id',
                          order_tenant_id: 'clientid',
                          timestamp_utc: 'filter_timestamp_utc',
                          detail_uuid: 'detail_uuid'
                        }
                      }
                    }
                  ])
                }
              }}
              editMode={false}
            />
          }
        />
        <Route path="/appbuilder/101/view" element={<Destination />} />
      </Routes>
    </MemoryRouter>
  );
  const link = await screen.findByRole('link', { name: 'Open order' });
  expect(link).toHaveAttribute('href', `${basename}${route}`);
  fireEvent.click(link);
  expect(screen.getByTestId('destination')).toHaveTextContent(route);
});

test('copy action only copies the formatted displayed masked value', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  render(
    <RecordSummaryComponent
      component={{
        id: 'account',
        type: 'recordsummary',
        properties: {
          fields: JSON.stringify([{ field: 'masked_account', label: 'Account number', copyable: true }])
        }
      }}
      editMode={false}
    />
  );
  await screen.findByText('**** 1234');
  fireEvent.click(screen.getByRole('button', { name: 'Copy Account number' }));
  expect(writeText).toHaveBeenCalledWith('**** 1234');
  expect(writeText).not.toHaveBeenCalledWith('1234567890121234');
  await screen.findByRole('status');
});

test('a configured mandatory link key prevents incomplete customer-history navigation', async () => {
  render(
    <MemoryRouter>
      <RecordSummaryComponent
        component={{
          id: 'summary',
          type: 'recordsummary',
          properties: {
            fields: JSON.stringify([
              {
                field: 'order_id',
                label: 'Customer history',
                link: {
                  pageId: 999001,
                  label: 'Customer history',
                  params: { customer_id: 'order_id', order_tenant_id: 'clientid', anchor_timestamp_utc: 'detail_uuid' },
                  requiredParams: ['customer_id', 'order_tenant_id', 'anchor_timestamp_utc']
                }
              }
            ])
          }
        }}
        editMode={false}
      />
    </MemoryRouter>
  );
  await screen.findByText('ORD & 42');
  expect(screen.queryByRole('link', { name: 'Customer history' })).toBeNull();
});
