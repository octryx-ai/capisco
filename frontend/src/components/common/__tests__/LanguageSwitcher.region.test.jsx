/**
 * The browser reports "es-MX": the switcher must show Spanish (the page runs in Spanish), not the first option English.
 */
import React from 'react';
import { vi, test, expect } from 'vitest';
import { render, waitFor } from '@testing-library/react';

const i18nStub = vi.hoisted(() => ({ language: 'es-MX', changeLanguage: vi.fn(), on: vi.fn(), off: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k, o) => (o && o.defaultValue) || k, i18n: i18nStub }) }));
vi.mock('../../../i18n', () => ({ loadLanguageTranslations: vi.fn() }));
vi.mock('../../../services/LanguageService', () => ({
  default: { getActiveLanguages: () => Promise.resolve([{ languageCode: 'en', languageName: 'English' }, { languageCode: 'es', languageName: 'Español' }]) }
}));

import LanguageSwitcher, { baseLanguage } from '../LanguageSwitcher';

test('a regional browser language selects its base language', async () => {
  expect(baseLanguage('es-MX')).toBe('es');
  const { container } = render(<LanguageSwitcher />);
  await waitFor(() => expect(container.querySelectorAll('option').length).toBe(2));
  expect(container.querySelector('select').value).toBe('es');
});
