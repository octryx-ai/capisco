import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ButtonComponent } from '../ButtonComponent';
import { refreshPageQueries } from '../../../utils/pageParams';

const execute = vi.hoisted(() => vi.fn());
const order = vi.hoisted(() => [] as string[]);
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
vi.mock('../../../utils/pageParams', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../utils/pageParams')>()),
  refreshPageQueries: vi.fn(async () => {
    order.push('refresh');
  })
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, options: any) => options?.defaultValue?.replace('{{workflow}}', options.workflow) || key })
}));

const button = (properties: Record<string, unknown> = {}) =>
  ({
    id: 'close-order',
    type: 'button',
    content: 'Close order',
    properties: { mainAction: { workflowId: '1', showResultDialog: false, requiresSelection: false }, ...properties }
  }) as any;

const reloads: string[] = [];
const onDataChanged = (event: Event) => reloads.push((event as CustomEvent).detail?.source);

beforeEach(() => {
  execute.mockReset();
  execute.mockImplementation(async () => {
    order.push('run');
    return { success: true, workflowName: 'Close order' };
  });
  order.length = 0;
  reloads.length = 0;
  vi.mocked(refreshPageQueries).mockClear();
  document.addEventListener('appbuilder-data-changed', onDataChanged);
});
afterEach(() => {
  document.removeEventListener('appbuilder-data-changed', onDataChanged);
  cleanup();
});

it('a finished workflow run tells the grids to reload', async () => {
  render(<ButtonComponent component={button()} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Close order' }));
  await waitFor(() => expect(reloads).toEqual(['close-order']));
  expect(refreshPageQueries).not.toHaveBeenCalled();
});

it('refreshQueries re-runs the page queries after the run, not before it', async () => {
  render(<ButtonComponent component={button({ refreshQueries: true })} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Close order' }));
  await waitFor(() => expect(order).toEqual(['run', 'refresh']));
});

it('a failed run does not reload', async () => {
  execute.mockResolvedValue({ success: false, error: 'Denied' });
  render(<ButtonComponent component={button({ refreshQueries: true })} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Close order' }));
  await waitFor(() => expect(execute).toHaveBeenCalled());
  expect(reloads).toEqual([]);
  expect(refreshPageQueries).not.toHaveBeenCalled();
});
