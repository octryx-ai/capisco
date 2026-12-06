/** A required input nobody touched yet is not shown as invalid on first render; it is once edited or left empty. */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ParameterFormComponent } from '../ParameterFormComponent';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
afterEach(cleanup);

const schema = JSON.stringify([{ name: 'reason', label: 'Reason', type: 'string', required: true, defaultValue: '', maxLength: 200 }]);
const draw = () => render(<ParameterFormComponent component={{ id: 'p', type: 'parameterform', properties: { schema, stateName: 'reasonForm' } } as any} editMode={false} />);

test('untouched: not invalid, no error text, but not valid either', () => {
  draw();
  const input = screen.getByLabelText(/Reason/);
  expect(input.getAttribute('aria-invalid')).toBe('false');
  expect(screen.queryByText('parameterform.error.required')).toBeNull();
  expect(screen.getByText('parameterform.complete')).toBeTruthy();
});

test('left empty after a visit: marked as required', () => {
  draw();
  const input = screen.getByLabelText(/Reason/);
  fireEvent.blur(input);
  expect(input.getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByText('parameterform.error.required')).toBeTruthy();
});
