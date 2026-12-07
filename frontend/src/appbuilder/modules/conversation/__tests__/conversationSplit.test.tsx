/** "Move to new conversation": offered to the team with a split workflow, which gets conversation, entry and subject. */
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConversationComponent } from '../ConversationComponent';

const state = vi.hoisted(() => ({
  rows: [] as any[],
  byId: vi.fn(async (..._args: any[]) => ({ success: true }) as any),
  calls: [] as Array<{ url: string; body?: any }>
}));
const interpolate = (text: string, o: any = {}) => String(text).replace(/\{\{(\w+)\}\}/g, (_m, k) => String(o?.[k] ?? ''));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => interpolate(o?.defaultValue ?? k, o), i18n: { language: 'en' } })
}));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: () => ({ data: state.rows, row: state.rows[0], loading: false, error: null, exists: true, run: vi.fn(), truncated: false })
}));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), user: { username: 'robin' } }) }));
vi.mock('../../../../services/WorkflowService', () => ({ default: class { executeWorkflowById = state.byId; executeWorkflow = state.byId; } }));
vi.mock('../../../utils/pageDataRefresh', () => ({ DATA_CHANGED_EVENT: 'x', refreshPageData: vi.fn() }));
vi.mock('../../../utils/notification', () => ({ showNotification: vi.fn() }));

beforeEach(() => {
  state.rows = [
    { id: 'm1', created_at: '2026-10-08T07:00:00Z', kind: 'in', author: 'Ann', author_address: 'ann@example.test', subject: 'VPN', body: 'VPN fails', conversation: 'C-7KQ2M4XD' },
    { id: 'm2', created_at: '2026-10-08T08:00:00Z', kind: 'in', author: 'Ann', author_address: 'ann@example.test', subject: 'Printer', body: 'Also the printer', conversation: 'C-7KQ2M4XD' }
  ];
  state.byId.mockClear();
});
afterEach(() => cleanup());

const draw = (props: Record<string, unknown>) =>
  render(<ConversationComponent component={{ id: 'conv', type: 'conversation', properties: { queryName: 'q', workflowId: '9', ...props } } as any} editMode={false} />);

test('The split workflow runs with the conversation, the entry and the edited subject', async () => {
  draw({ splitWorkflowId: '31' });
  fireEvent.click(screen.getAllByRole('button', { name: 'Move to new conversation' })[1]);
  fireEvent.change(screen.getByRole('textbox', { name: 'Subject' }), { target: { value: 'Printer on floor 2' } });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Move' }));
  });
  await waitFor(() => expect(state.byId).toHaveBeenCalled());
  expect(state.byId.mock.calls[0][0]).toBe('31');
  expect(state.byId.mock.calls[0][1]).toEqual({ conversation: 'C-7KQ2M4XD', entryIds: ['m2'], subject: 'Printer on floor 2' });
});

test('Without a split workflow, or with a single entry, nothing is offered', () => {
  draw({});
  expect(screen.queryByRole('button', { name: 'Move to new conversation' })).toBeNull();
  cleanup();
  state.rows = state.rows.slice(0, 1);
  draw({ splitWorkflowId: '31' });
  expect(screen.queryByRole('button', { name: 'Move to new conversation' })).toBeNull();
});
