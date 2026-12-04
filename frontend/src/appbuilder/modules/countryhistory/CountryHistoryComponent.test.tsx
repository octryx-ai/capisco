import React from 'react';
import { render, waitFor, fireEvent } from '@testing-library/react';
import { CountryHistoryComponent } from './CountryHistoryComponent';
const state = vi.hoisted(() => ({
  exists: true,
  loading: false,
  error: null,
  truncated: true,
  data: [
    { id: '1', at: '2026-10-19T12:00:00Z', country: 'FR' },
    { id: '2', at: '2026-10-20T12:00:00Z', country: null }
  ]
}));
vi.mock('../../hooks/usePageData', () => ({ usePageQuery: () => state }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'fr' } }) }));
test('map and table are localized; unknown and limited scope remain visible', async () => {
  const view = render(
    <CountryHistoryComponent
      component={{
        id: 'countries',
        type: 'countryhistory',
        properties: { queryName: 'countries', countryField: 'country', timeField: 'at', observationIdField: 'id' }
      }}
      editMode={false}
    />
  );
  await waitFor(() => expect(view.getByRole('button', { name: 'France' })).toBeVisible());
  expect(view.getByText('countryHistory.unknown')).toBeVisible();
  expect(view.getByText('countryHistory.truncated')).toBeVisible();
  fireEvent.click(view.getByRole('button', { name: 'France' }));
  expect(view.getByRole('button', { name: 'France' })).toHaveAttribute('aria-pressed', 'true');
  expect(view.getByRole('img').querySelectorAll('path').length).toBeGreaterThan(100);
});

test('invalid configured time zone is reported as configuration error', async () => {
  const view = render(
    <CountryHistoryComponent
      component={{ id: 'invalid-zone', type: 'countryhistory', properties: { queryName: 'countries', timeZone: 'Invalid/Zone' } }}
      editMode={false}
    />
  );
  await waitFor(() => expect(view.getByRole('alert')).toHaveTextContent('countryHistory.invalid'));
});
