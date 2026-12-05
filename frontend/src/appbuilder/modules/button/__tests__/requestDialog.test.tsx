import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ButtonComponent } from '../ButtonComponent';

const execute = vi.hoisted(() => vi.fn());
vi.mock('../../../../services/WorkflowService', () => ({
  default: class {
    executeWorkflowById = execute;
  }
}));
vi.mock('../../../../context/AuthContext', () => ({
  useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), user: { username: 'synthetic-user' } })
}));
vi.mock('../../../../context/ConfirmContext', () => ({ useConfirm: () => vi.fn() }));
vi.mock('../../../hooks/useEventManager', () => ({ useFireEvent: () => vi.fn() }));
vi.mock('../../../utils/notification', () => ({ showNotification: vi.fn() }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, options: any) => options?.defaultValue?.replace('{{fields}}', options.fields) || key })
}));

const fields = JSON.stringify([
  { name: 'reason', label: 'Reason', mandatory: true },
  { name: 'priority', label: 'Priority', type: 'select', options: ['low', 'high'] }
]);
const component = {
  id: 'request-button',
  type: 'button',
  content: 'Escalate',
  properties: {
    mainAction: { workflowId: '3', requestFields: fields, additionalPayload: '{"kind":"escalation"}', showResultDialog: false }
  }
} as any;

beforeEach(() => execute.mockReset());
afterEach(cleanup);

it('asks for the request fields before the run and sends them with the fixed payload', async () => {
  execute.mockResolvedValue({ success: true, workflowName: 'Escalate' });
  render(<ButtonComponent component={component} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Escalate' }));

  const dialog = await screen.findByRole('dialog', { name: 'Escalate' });
  expect(execute).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(dialog).toHaveTextContent('Please fill in: Reason');
  fireEvent.change(screen.getByRole('textbox', { name: 'Reason' }), { target: { value: 'Waiting too long' } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Priority' }), { target: { value: 'high' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

  await waitFor(() => expect(execute).toHaveBeenCalled());
  expect(execute.mock.calls[0][1]).toEqual({ selectedRow: null, reason: 'Waiting too long', priority: 'high', kind: 'escalation' });
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('runs nothing when the request dialog is cancelled', async () => {
  render(<ButtonComponent component={component} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Escalate' }));
  await screen.findByRole('dialog');
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(execute).not.toHaveBeenCalled();
});
