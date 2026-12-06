/** A stat tile in a cell with a fixed height (flowHeight) fills it, so it lines up with a bignumber tile beside it. */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { StatComponent } from '../StatComponent';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue ?? k }) }));
afterEach(cleanup);

test('fills the height of its cell without a sparkline as well', () => {
  render(<StatComponent component={{ id: 's', type: 'stat', flowHeight: 140, properties: { label: 'Open orders', value: '12' } } as any} editMode={false} />);
  let tile: HTMLElement | null = screen.getByText('Open orders');
  while (tile && tile.style.borderRadius !== 'var(--apb-radius)') tile = tile.parentElement;
  expect(tile?.style.height).toBe('100%');
});
