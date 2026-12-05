/** The stat label always rendered in capitals, unlike the bignumber tile beside it; uppercaseLabel 'false' keeps it as written. */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { StatComponent } from '../StatComponent';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue ?? k }) }));
afterEach(cleanup);

const label = (properties: Record<string, unknown>) => {
  render(<StatComponent component={{ id: 's', type: 'stat', properties: { label: 'Failures 28 d', value: '12', ...properties } } as any} editMode={false} />);
  return screen.getByText('Failures 28 d') as HTMLElement;
};

test('capitals by default', () => {
  expect(label({}).style.textTransform).toBe('uppercase');
});

test("uppercaseLabel 'false' keeps the label as written", () => {
  const shown = label({ uppercaseLabel: 'false' });
  expect(shown.style.textTransform).toBe('');
  expect(shown.style.letterSpacing).toBe('');
});
