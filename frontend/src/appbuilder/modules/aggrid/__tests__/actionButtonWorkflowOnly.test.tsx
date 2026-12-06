import React from 'react';
import { render, screen } from '@testing-library/react';
import { ActionButtonEditor } from '../properties/sections/actionbar/ActionButtonEditor';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue || k }) }));

/** A grid button starts a workflow: other action types are offered only on buttons that already use them. */
const typeSelect = () => screen.getAllByRole('combobox')[0] as HTMLSelectElement;
const options = () => Array.from(typeSelect().options).map(o => o.value);

it('offers only Workflow for a workflow button', () => {
  render(<ActionButtonEditor button={{ id: 'b', label: 'Close', actionType: 'workflow', workflow: 'Close record' } as any} dialogs={[]} onChange={() => undefined} />);
  expect(options()).toEqual(['workflow']);
  expect(screen.queryByText(/Buttons start a workflow/)).toBeNull();
});

it('keeps a legacy http button working but says to move it into a workflow', () => {
  render(<ActionButtonEditor button={{ id: 'b', label: 'Ping', actionType: 'http', httpUrl: 'https://example.com' } as any} dialogs={[]} onChange={() => undefined} />);
  expect(options()).toEqual(['workflow', 'http']);
  expect(typeSelect().value).toBe('http');
  expect(screen.getByText(/Buttons start a workflow/)).toBeTruthy();
});
