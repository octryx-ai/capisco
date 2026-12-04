import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
const a = vi.hoisted(() => ({
  open: true,
  model: 'default',
  setModel: vi.fn(),
  close: vi.fn(),
  messages: [],
  conversations: [],
  context: { pageId: null, selections: [] },
  capabilities: { enabled: false, dataRouteApproved: false },
  fresh: vi.fn(),
  refresh: vi.fn(),
  includeContext: true,
  includeSelection: false,
  setIncludeContext: vi.fn(),
  setIncludeSelection: vi.fn(),
  send: vi.fn()
}));
vi.mock('../AssistantState', () => ({ useAssistant: () => a }));
vi.mock('../../context/ConfirmContext', () => ({ useConfirm: () => vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
import AssistantDrawer from '../AssistantDrawer';
it('names the modal, anchors it right, and blocks sending while disabled', () => {
  render(
    <MemoryRouter>
      <AssistantDrawer />
    </MemoryRouter>
  );
  const dialog = screen.getByRole('dialog');
  expect(dialog.getAttribute('aria-modal')).toBe('true');
  expect(screen.getByText('assistant.title')).toBeInTheDocument();
  expect(dialog.querySelector('.justify-end')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'assistant.send' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'assistant.close' }));
  expect(a.close).toHaveBeenCalledOnce();
});

import AssistantChat from '../AssistantChat';
it('keeps a rejected question and clears it only after successful admission', async () => {
  a.capabilities = {
    enabled: true,
    ready: true,
    allowed: true,
    models: [{ alias: 'default', label: 'Default model', region: 'Gateway' }],
    defaultModel: 'default',
    dataRouteApproved: true
  };
  a.send.mockResolvedValue(false);
  render(
    <MemoryRouter>
      <AssistantChat />
    </MemoryRouter>
  );
  const input = screen.getByLabelText('assistant.prompt');
  fireEvent.change(input, { target: { value: 'Keep this question on 429' } });
  fireEvent.click(screen.getByRole('button', { name: 'assistant.send' }));
  await waitFor(() => expect(a.send).toHaveBeenCalled());
  expect(input).toHaveValue('Keep this question on 429');
  a.send.mockResolvedValue(true);
  fireEvent.click(screen.getByRole('button', { name: 'assistant.send' }));
  await waitFor(() => expect(input).toHaveValue(''));
});

it('disables and unchecks selection when none is approved even if the preference is checked', () => {
  a.includeSelection = true;
  a.context = { pageId: 18, selections: [] };
  render(
    <MemoryRouter>
      <AssistantChat />
    </MemoryRouter>
  );
  const check = screen.getByRole('checkbox', { name: 'assistant.useSelection' });
  expect(check).toBeDisabled();
  expect(check).not.toBeChecked();
});
