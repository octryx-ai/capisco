import React from 'react';
import { render, screen } from '@testing-library/react';
import { RecordSummaryComponent } from '../recordsummary/RecordSummaryComponent';

const translations = vi.hoisted(() => ({ t: (key: string, options: any = {}) => options.defaultValue || key, i18n: { resolvedLanguage: 'en-GB' } }));
vi.mock('react-i18next', () => ({ useTranslation: () => translations }));
const source = vi.hoisted(() => ({ row: { amount: '12.5', ccy: 'KWD' }, loading: false, error: null }));
vi.mock('../../hooks/useRecordSource', () => ({ useRecordSource: () => source }));

test('summary uses the same explicit raw currency source without adding a currency symbol', async () => {
  const component = {
    id: 'summary',
    type: 'recordsummary',
    properties: { fields: JSON.stringify([{ field: 'amount', label: 'Amount', type: 'number', numberPrecision: 'currency', currencyField: 'ccy' }]) }
  } as any;
  const view = render(<RecordSummaryComponent component={component} editMode={false} />);
  expect(await screen.findByText('12.500')).toBeTruthy();
  source.row = { amount: '12.5', ccy: 'INVALID' };
  view.rerender(<RecordSummaryComponent component={component} editMode={false} />);
  expect(await screen.findByText('12.5')).toBeTruthy();
});
