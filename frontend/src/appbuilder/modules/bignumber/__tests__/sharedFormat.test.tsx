import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { BigNumberComponent } from '../BigNumberComponent';

const presentation = vi.hoisted(() => ({ formatProfiles: {} as Record<string, any>, presentationLoading: false }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => presentation }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o?: any) => o?.defaultValue || _k }) }));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: () => ({ exists: true, loading: false, error: null, data: [{ value: 1234.5 }], truncated: false })
}));
const renderValue = (local: Record<string, string> = {}) => (
  <BigNumberComponent
    editMode={false}
    component={
      {
        id: 'metric',
        type: 'bignumber',
        content: 'Population',
        properties: { queryName: 'q', valueField: 'value', showSparkline: 'false', formatProfileId: 'number', ...local }
      } as any
    }
  />
);
afterEach(() => {
  cleanup();
  presentation.formatProfiles = {};
  presentation.presentationLoading = false;
});
test('a shared decimal change reaches the rendered metric without changing its binding', () => {
  presentation.formatProfiles = { number: { format: 'number', decimals: 2, numberLocale: 'pt-BR' } };
  const { rerender } = render(renderValue());
  expect(screen.getByText(new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(1234.5))).toBeInTheDocument();
  presentation.formatProfiles = { number: { format: 'number', decimals: 3, numberLocale: 'pt-BR' } };
  rerender(renderValue());
  expect(screen.getByText(new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(1234.5))).toBeInTheDocument();
});
test('an explicit local precision wins over the shared default', () => {
  presentation.formatProfiles = { number: { format: 'number', decimals: 3, numberLocale: 'pt-BR' } };
  render(renderValue({ decimals: '1' }));
  expect(screen.getByText(new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(1234.5))).toBeInTheDocument();
});
test('an invalid local locale gives a configuration error instead of crashing the page', () => {
  presentation.formatProfiles = { number: { format: 'number', decimals: 2, numberLocale: 'pt-BR' } };
  render(renderValue({ numberLocale: 'not_a_locale' }));
  expect(screen.getByText('The number locale is invalid.')).toBeInTheDocument();
});

test('shared metadata in flight shows loading without a false configuration error', () => {
  presentation.presentationLoading = true;
  render(renderValue());
  expect(screen.queryByText('Choose an available numeric field format.')).not.toBeInTheDocument();
});
