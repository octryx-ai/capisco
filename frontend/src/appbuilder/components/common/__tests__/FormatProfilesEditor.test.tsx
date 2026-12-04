import React, { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { FormatProfilesEditor } from '../FormatProfilesEditor';
import { validFormatProfiles, FormatProfiles } from '../../../utils/formatProfiles';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any = {}) => options.defaultValue || key }) }));
vi.mock('../MappingListPicker', () => ({ MappingListPicker: () => null }));

it('shows absent legacy settings honestly without mutating a shared profile on open', () => {
  const change = vi.fn();
  render(<FormatProfilesEditor value={{ legacy: { mappingListId: '42' }, numeric: { format: 'number' } }} onChange={change} />);
  const legacy = screen.getByText('legacy').closest('details')!;
  const view = within(legacy);
  for (const name of ['Value format', 'Table alignment', 'Reference appearance']) expect(view.getByRole('combobox', { name })).toHaveValue('');
  expect(screen.getByRole('spinbutton', { name: 'Decimal places' })).toHaveValue(null);
  expect(change).not.toHaveBeenCalled();
});

it('creates explicit defaults and preserves them through serialization and reopening', () => {
  const change = vi.fn();
  const { rerender } = render(<FormatProfilesEditor value={{}} onChange={change} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'New format key' }), { target: { value: 'order-status' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add shared format' }));
  const saved = validFormatProfiles(JSON.parse(JSON.stringify(change.mock.calls[0][0])));
  expect(saved['order-status']).toEqual({
    format: 'text',
    align: 'left',
    referencePresentation: 'plain',
    referenceLabel: 'display',
    referenceLookup: 'source'
  });
  rerender(<FormatProfilesEditor value={saved} onChange={change} />);
  expect(screen.getByRole('combobox', { name: 'Reference appearance' })).toHaveValue('plain');
  expect(screen.getByRole('combobox', { name: 'Value format' })).toHaveValue('text');
  expect(screen.getByRole('combobox', { name: 'Table alignment' })).toHaveValue('left');
  expect(change).toHaveBeenCalledOnce();
});

it('clears precision without replacing inheritance with zero or changing other profiles', () => {
  let final: FormatProfiles = {};
  const Harness = () => {
    const [value, setValue] = useState<FormatProfiles>({
      numeric: { format: 'number', decimals: 3, mappingListId: '42' },
      untouched: { referencePresentation: 'compact' }
    });
    return (
      <FormatProfilesEditor
        value={value}
        onChange={next => {
          final = next;
          setValue(next);
        }}
      />
    );
  };
  render(<Harness />);
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Decimal places' }), { target: { value: '' } });
  expect(validFormatProfiles(JSON.parse(JSON.stringify(final)))).toEqual({
    numeric: { format: 'number', mappingListId: '42' },
    untouched: { referencePresentation: 'compact' }
  });
});

it('configures currency precision, clears field binding for a static code and survives reopening', () => {
  let saved: FormatProfiles = {};
  const Harness = () => {
    const [value, setValue] = useState<FormatProfiles>({ amount: { format: 'number', decimals: 3 } });
    return (
      <FormatProfilesEditor
        value={value}
        onChange={next => {
          saved = next;
          setValue(next);
        }}
      />
    );
  };
  const view = render(<Harness />);
  fireEvent.change(screen.getByRole('combobox', { name: 'Decimal precision' }), { target: { value: 'currency' } });
  expect(screen.queryByRole('spinbutton', { name: 'Decimal places' })).toBeNull();
  fireEvent.change(screen.getByRole('textbox', { name: 'Currency field (ISO code)' }), { target: { value: 'currency_code' } });
  expect(screen.getByRole('textbox', { name: 'Static currency code (without field)' })).toBeDisabled();
  fireEvent.change(screen.getByRole('textbox', { name: 'Currency field (ISO code)' }), { target: { value: '' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Static currency code (without field)' }), { target: { value: 'kwd' } });
  fireEvent.click(screen.getByText('Shared currency precision overrides (0)'));
  fireEvent.change(screen.getByRole('textbox', { name: 'New ISO currency code' }), { target: { value: 'cop' } });
  expect(screen.getByRole('button', { name: 'Add currency rule' })).toBeDisabled();
  fireEvent.change(screen.getByRole('spinbutton', { name: 'New decimal places' }), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add currency rule' }));
  const reopened = validFormatProfiles(JSON.parse(JSON.stringify(saved)));
  expect(reopened.amount).toMatchObject({ numberPrecision: 'currency', currencyField: '', currencyCode: 'KWD', currencyDecimals: { COP: 2 }, decimals: 3 });
  view.unmount();
  render(<FormatProfilesEditor value={reopened} onChange={vi.fn()} />);
  expect(screen.getByRole('combobox', { name: 'Decimal precision' })).toHaveValue('currency');
  expect(screen.getByRole('textbox', { name: 'Static currency code (without field)' })).toHaveValue('KWD');
});
