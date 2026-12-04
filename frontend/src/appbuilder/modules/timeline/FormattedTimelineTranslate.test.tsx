import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { FormattedTimelineText } from './FormattedTimelineText';
const { i18n, presentation } = vi.hoisted(() => ({ i18n: { t: (k: string) => k, i18n: { language: 'fr' } }, presentation: { formatProfiles: {} } }));
vi.mock('react-i18next', () => ({ useTranslation: () => i18n }));
vi.mock('../../utils/usePagePresentation', () => ({ usePagePresentation: () => presentation }));
afterEach(() => vi.unstubAllGlobals());
test('a "translate" field is shown in the viewer language, a literal operator note is never sent for translation', async () => {
  const fetchMock = vi.fn(async (_url: string, init: any) => {
    const { texts } = JSON.parse(init.body);
    return {
      ok: true,
      json: async () => ({
        translations: texts.map((x: string) => (x === '1. Did you receive the parcel? → Yes' ? '1. Avez-vous reçu le colis ? → Oui' : null))
      })
    };
  });
  vi.stubGlobal('fetch', fetchMock);
  const row = { detail: 'by anna — Call: customer not reached – Please call back tomorrow', call_answers: '1. Did you receive the parcel? → Yes' };
  render(
    <FormattedTimelineText
      row={row}
      fields={[
        { field: 'detail', literal: true },
        { field: 'call_answers', translate: true }
      ]}
    />
  );
  expect(await screen.findByText('by anna — Call: customer not reached – Please call back tomorrow · 1. Avez-vous reçu le colis ? → Oui')).toBeInTheDocument();
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ texts: ['1. Did you receive the parcel? → Yes'], language: 'fr' });
});
