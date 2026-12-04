import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ButtonComponent } from '../ButtonComponent';
import { showNotification } from '../../../utils/notification';
const execute = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
vi.mock('../../../utils/pageActions', async orig => ({ ...((await orig()) as any), executePageAction: execute }));
vi.mock('../../../utils/pageParams', async orig => ({ ...((await orig()) as any), refreshPageQueries: refresh }));
vi.mock('../../../../services/WorkflowService', () => ({ default: class {} }));
vi.mock('../../../../context/AuthContext', () => ({
  useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), user: { username: 'synthetic-user' } })
}));
vi.mock('../../../../context/ConfirmContext', () => ({ useConfirm: () => vi.fn() }));
vi.mock('../../../hooks/useEventManager', () => ({ useFireEvent: () => vi.fn() }));
vi.mock('../../../utils/notification', () => ({ showNotification: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any) => options?.defaultValue || key }) }));
const component = (serverActionParams = '{"jobId":"synthetic"}') =>
  ({ id: 'button-start', type: 'button', content: 'Job starten', properties: { serverAction: 'jobs.start', serverActionParams } }) as any;
beforeEach(() => {
  execute.mockReset();
  refresh.mockReset();
  vi.mocked(showNotification).mockClear();
});
afterEach(cleanup);
it('keeps a failed server action visible at the button and reloads the page data', async () => {
  const { PageActionError } = await import('../../../utils/pageActions');
  execute.mockRejectedValue(new PageActionError('pageAction.queuePaused', "La file d'attente est en pause.", 409));
  render(<ButtonComponent component={component()} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Job starten' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe("La file d'attente est en pause."));
  expect(showNotification).toHaveBeenCalledWith("La file d'attente est en pause.", 'error');
  expect(refresh).toHaveBeenCalledTimes(1);
});
it('does not reload when the parameters were invalid locally, and clears the error on success', async () => {
  render(<ButtonComponent component={component('not json')} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Job starten' }));
  await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
  expect(refresh).not.toHaveBeenCalled();
  expect(execute).not.toHaveBeenCalled();
  cleanup();
  execute.mockResolvedValue({ runId: 'r1' });
  render(<ButtonComponent component={component()} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Job starten' }));
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole('alert')).toBeNull();
});
