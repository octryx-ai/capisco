import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ButtonComponent } from '../ButtonComponent';
import { showNotification } from '../../../utils/notification';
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
  useTranslation: () => ({ t: (key: string, options: any) => options?.defaultValue?.replace('{{workflow}}', options.workflow) || key })
}));
const component = (successText?: string) =>
  ({
    id: 'button-qa',
    type: 'button',
    content: 'Request training',
    properties: { mainAction: { workflowId: '1', successText, showResultDialog: false, requiresSelection: false } }
  }) as any;
beforeEach(() => {
  execute.mockReset();
  vi.mocked(showNotification).mockClear();
});
afterEach(cleanup);
it('uses the configured admission success text only after a successful workflow', async () => {
  execute.mockResolvedValue({ success: true, data: { accepted: true, runId: 'synthetic-run' }, workflowName: 'Synthetic admission' });
  render(<ButtonComponent component={component('Order saved')} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Request training' }));
  await waitFor(() => expect(showNotification).toHaveBeenCalledWith('Order saved', 'success'));
});
it('preserves the existing toast when no success text is configured', async () => {
  execute.mockResolvedValue({ success: true, workflowName: 'Existing workflow' });
  render(<ButtonComponent component={component()} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Request training' }));
  await waitFor(() => expect(showNotification).toHaveBeenCalledWith('Existing workflow started', 'success'));
});
it('does not show the configured success message for a failed workflow', async () => {
  execute.mockResolvedValue({ success: false, error: 'Denied' });
  render(<ButtonComponent component={component('Order saved')} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Request training' }));
  await waitFor(() => expect(execute).toHaveBeenCalled());
  expect(showNotification).not.toHaveBeenCalledWith('Order saved', 'success');
});
