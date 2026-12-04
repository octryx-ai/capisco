import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { DelimitedTableProperties } from '../DelimitedTableProperties';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any = {}) => options.defaultValue || key }) }));
vi.mock('../../../components/common/FormatProfilePicker', () => ({ FormatProfilePicker: () => null }));

test('saves currency precision and both source choices through the CSV visual properties', () => {
  let final: any;
  const Harness = () => {
    const [component, setComponent] = useState<any>({
      id: 'csv',
      type: 'delimitedtable',
      properties: { columns: JSON.stringify([{ name: 'amount', format: 'number' }]) }
    });
    return (
      <DelimitedTableProperties
        component={component}
        containerId="c"
        onUpdateComponent={(_id: any, _container: any, patch: any) => {
          final = { ...component, ...patch };
          setComponent(final);
        }}
      />
    );
  };
  const view = render(<Harness />);
  fireEvent.change(screen.getByRole('combobox', { name: 'Decimal precision' }), { target: { value: 'currency' } });
  fireEvent.change(screen.getByLabelText('Currency field (ISO code)'), { target: { value: 'ccy' } });
  expect(JSON.parse(final.properties.columns)[0]).toMatchObject({ numberPrecision: 'currency', currencyField: 'ccy' });
  expect(screen.getByLabelText('Static currency code (without field)')).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Currency field (ISO code)'), { target: { value: '' } });
  fireEvent.change(screen.getByLabelText('Static currency code (without field)'), { target: { value: 'jpy' } });
  expect(JSON.parse(final.properties.columns)[0]).toMatchObject({ currencyField: '', currencyCode: 'JPY' });
  view.unmount();
  render(<DelimitedTableProperties component={JSON.parse(JSON.stringify(final))} containerId="c" onUpdateComponent={vi.fn()} />);
  expect(screen.getByRole('combobox', { name: 'Decimal precision' })).toHaveValue('currency');
  expect(screen.getByLabelText('Static currency code (without field)')).toHaveValue('JPY');
});
