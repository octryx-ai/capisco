import React from 'react';
import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { createInstance } from 'i18next';
import { ReferenceValue } from '../../components/common/ReferenceValue';

vi.mock('../usePagePresentation', () => ({ usePagePresentation: () => ({}) }));
vi.mock('../../services/mappingListCache', async original => ({
  ...(await original<typeof import('../../services/mappingListCache')>()),
  useMappingItems: () => [{ sourceValue: 'UNASSIGNED', displayValue: 't:case.unassigned', textValue: 't:case.unassigned' }]
}));

test('controlled reference label follows the selected language without translating raw identities', async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: 'de',
    fallbackLng: 'en',
    resources: { de: { translation: { 'case.unassigned': 'Unzugewiesen' } }, en: { translation: { 'case.unassigned': 'Unassigned' } } }
  });
  const ui = (value: string, source = false) => (
    <I18nextProvider i18n={i18n}>
      <ReferenceValue value={value} mappingListId="assignment" options={{ referenceLabel: source ? 'source' : 'display' }} />
    </I18nextProvider>
  );
  const view = render(ui('UNASSIGNED'));
  expect(screen.getByText('Unzugewiesen')).toBeTruthy();
  await i18n.changeLanguage('en');
  view.rerender(ui('UNASSIGNED'));
  expect(screen.getByText('Unassigned')).toBeTruthy();
  expect(screen.getByTitle('Unassigned')).toBeTruthy();
  view.rerender(ui('t:case.unassigned'));
  expect(screen.getByText('t:case.unassigned')).toBeTruthy();
  view.rerender(ui('UNASSIGNED', true));
  expect(screen.getByText('UNASSIGNED')).toBeTruthy();
});
