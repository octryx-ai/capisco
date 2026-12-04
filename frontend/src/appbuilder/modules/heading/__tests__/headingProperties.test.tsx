import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { HeadingProperties } from '../HeadingProperties';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any = {}) =>
  String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? '')) }) }));
afterEach(() => window.localStorage.clear());

it('shows the chosen alignment and level as selected (the old buttons looked identical) and writes the same values', () => {
  const onUpdateComponent = vi.fn();
  render(<HeadingProperties component={{ id: 'h', type: 'heading', content: 'Tickets', properties: { level: 'h3', align: 'center', keep: 1 } } as any}
    containerId="c" onUpdateComponent={onUpdateComponent} />);
  expect(screen.getByRole('radio', { name: 'Centre' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Left' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: 'Heading 3 (H3)' })).toBeChecked();

  fireEvent.click(screen.getByRole('radio', { name: 'Right' }));
  expect(onUpdateComponent).toHaveBeenLastCalledWith('h', 'c', { properties: { level: 'h3', align: 'right', keep: 1 } });
  fireEvent.click(screen.getByRole('radio', { name: 'Heading 1 (H1)' }));
  expect(onUpdateComponent).toHaveBeenLastCalledWith('h', 'c', { properties: { level: 'h1', align: 'center', keep: 1 } });
  fireEvent.change(screen.getByLabelText('Icon'), { target: { value: 'Boxes' } });
  expect(onUpdateComponent.mock.lastCall![2].properties.icon).toBe('Boxes');
});
