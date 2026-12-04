import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { TreemapTooltip } from '../TreemapComponent';
import { getVizTheme } from '../../../viz/theme';

afterEach(cleanup);
const node = { name: 'Electronics', value: 650, group: 'stopped', fill: '#c02f2f' };
const show = async (lng: 'en' | 'fr') => {
  const i18n = createInstance();
  await i18n.init({ lng, resources: {
    en: { translation: { 'widget.share': 'Share', 'field.eur': 'EUR', 'field.result': 'Result' } },
    fr: { translation: { 'widget.share': 'Part', 'field.eur': 'EUR', 'field.result': 'Résultat' } } } });
  return render(<I18nextProvider i18n={i18n}><TreemapTooltip active node={node} theme={getVizTheme('light')}
    groupField="result" valueField="eur" total={10000} /></I18nextProvider>);
};

it('speaks English in an English UI - no French word in the tooltip', async () => {
  await show('en');
  expect(screen.getByText(/^Share: 6.5%$/)).toBeInTheDocument();
  expect(screen.getByText(/^Result: stopped$/)).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/Part|Résultat/);
});

it('speaks French in a French UI', async () => {
  await show('fr');
  expect(screen.getByText(/^Part: 6.5%$/)).toBeInTheDocument();
  expect(screen.getByText(/^Résultat: stopped$/)).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/Share|Result/);
});
