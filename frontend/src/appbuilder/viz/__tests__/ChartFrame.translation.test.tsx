import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { ChartFrame } from '../ChartFrame';
const theme: any = { ink: { muted: '#666', secondary: '#666' }, status: { critical: '#a00' }, grid: '#ddd', surface: '#fff' };
it('renders translated table/chart labels and reacts to language changes without submitting a form', async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: 'de',
    fallbackLng: 'en',
    resources: {
      de: { translation: { 'datasetAccess.table': 'Tabelle', 'palette.type.chart': 'Diagramm' } },
      en: { translation: { 'datasetAccess.table': 'Table', 'palette.type.chart': 'Chart' } }
    }
  });
  let submitted = 0;
  render(
    <I18nextProvider i18n={i18n}>
      <form
        onSubmit={e => {
          e.preventDefault();
          submitted++;
        }}
      >
        <ChartFrame theme={theme} title="Test" tableColumns={[{ key: 'v', label: 'Value' }]} tableRows={[{ v: 1 }]}>
          <span>Drawing</span>
        </ChartFrame>
      </form>
    </I18nextProvider>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Tabelle' }));
  expect(screen.getByRole('table')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Diagramm' })).toBeVisible();
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  fireEvent.click(screen.getByRole('button', { name: 'Chart' }));
  expect(screen.getByText('Drawing')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Table' })).toBeVisible();
  expect(submitted).toBe(0);
});
