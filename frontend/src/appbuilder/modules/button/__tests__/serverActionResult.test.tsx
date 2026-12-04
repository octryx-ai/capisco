import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ButtonComponent } from '../ButtonComponent';
import { showNotification } from '../../../utils/notification';
import { useAppBuilderStore } from '../../../store';
import { getPageParams } from '../../../utils/textResolve';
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
const check = (extra: Record<string, unknown> = {}) =>
  ({
    id: 'button-check',
    type: 'button',
    content: 'Pre-check',
    properties: {
      serverAction: 'jobs.preflight',
      serverActionParams: '{"workspaceId":"analytics"}',
      resultParam: 'operationCheck',
      resultField: 'checkToken',
      resultVariable: 'operationCheckResult',
      silent: true,
      ...extra
    }
  }) as any;
beforeEach(() => {
  execute.mockReset();
  refresh.mockReset();
  vi.mocked(showNotification).mockClear();
  (window as any).appBuilderPageParams = {};
  window.history.replaceState(null, '', '/');
  useAppBuilderStore.getState().deleteGlobalVariable('operationCheckResult');
});
afterEach(cleanup);
it('keeps the whole answer as a variable, writes the token parameter and stays silent', async () => {
  execute.mockResolvedValue({ ready: true, checkToken: 'k.1.mac', message: 'Pre-check confirmed.' });
  render(<ButtonComponent component={check()} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Pre-check' }));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(getPageParams().operationCheck).toBe('k.1.mac');
  expect(useAppBuilderStore.getState().variables.operationCheckResult).toEqual({ ready: true, checkToken: 'k.1.mac', message: 'Pre-check confirmed.' });
  expect(showNotification).not.toHaveBeenCalled();
});
it('a not-ready answer removes an earlier token, a failure removes token and variable', async () => {
  (window as any).appBuilderPageParams = { operationCheck: 'old.1.mac' };
  execute.mockResolvedValue({ ready: false, checkToken: '', message: 'Runner not released yet.' });
  render(<ButtonComponent component={check()} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Pre-check' }));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(getPageParams().operationCheck).toBeUndefined();
  expect(useAppBuilderStore.getState().variables.operationCheckResult.message).toBe('Runner not released yet.');
  (window as any).appBuilderPageParams = { operationCheck: 'old.1.mac' };
  execute.mockRejectedValue(new Error('No permission'));
  fireEvent.click(screen.getByRole('button', { name: 'Pre-check' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('No permission'));
  expect(getPageParams().operationCheck).toBeUndefined();
  expect(useAppBuilderStore.getState().variables.operationCheckResult).toBeUndefined();
});
it('setParams writes page parameters from the row without leaving the page', async () => {
  const choose = { id: 'choose', type: 'button', content: 'Try', properties: { setParams: '{"modelActionId":"t-test","operationCheck":""}' } } as any;
  (window as any).appBuilderPageParams = { operationCheck: 'old.1.mac' };
  render(<ButtonComponent component={choose} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Try' }));
  await waitFor(() => expect(getPageParams().modelActionId).toBe('t-test'));
  expect(getPageParams().operationCheck).toBeUndefined();
  expect(window.location.search).toBe('?modelActionId=t-test');
  expect(execute).not.toHaveBeenCalled();
});
