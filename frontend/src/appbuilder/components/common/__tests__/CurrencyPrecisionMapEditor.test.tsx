import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { CurrencyPrecisionMapEditor } from '../CurrencyPrecisionMapEditor';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any = {}) => options.defaultValue || key }) }));

test('a large shared catalogue is collapsed, bounded and searchable instead of rendering every editor row', () => {
  const codes = (Intl as any).supportedValuesOf('currency').slice(0, 100) as string[];
  const rules = Object.fromEntries([...codes.map(code => [code, 2]), ['KWD', 3]]);
  const view = render(<CurrencyPrecisionMapEditor value={rules} onChange={vi.fn()} />);
  const details = view.container.querySelector('details')!;
  expect(details.open).toBe(false);
  fireEvent.click(details.querySelector('summary')!);
  expect(screen.getAllByRole('spinbutton', { name: 'Decimal places' })).toHaveLength(20);
  fireEvent.change(screen.getByRole('searchbox', { name: 'Find currency rule' }), { target: { value: 'kwd' } });
  expect(screen.getAllByRole('spinbutton', { name: 'Decimal places' })).toHaveLength(1);
  expect(screen.getByRole('spinbutton', { name: 'Decimal places' })).toHaveValue(3);
});

test('edits and removes a configured zero precision rule without substituting two digits', () => {
  let final: Record<string, number> = {};
  const Harness = () => {
    const [value, setValue] = useState({ JPY: 0, COP: 2 });
    return (
      <CurrencyPrecisionMapEditor
        value={value}
        onChange={next => {
          final = next;
          setValue(next as any);
        }}
      />
    );
  };
  const view = render(<Harness />);
  fireEvent.click(view.container.querySelector('summary')!);
  expect(screen.getAllByRole('spinbutton', { name: 'Decimal places' })[0]).toHaveValue(0);
  fireEvent.change(screen.getAllByRole('spinbutton', { name: 'Decimal places' })[1], { target: { value: '3' } });
  expect(final).toEqual({ JPY: 0, COP: 3 });
  fireEvent.click(screen.getByRole('button', { name: 'Remove currency rule COP' }));
  expect(final).toEqual({ JPY: 0 });
});
