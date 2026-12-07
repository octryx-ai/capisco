/** Snippets in the composer: listed for the conversation, asked values filled, the text inserted, nothing sent. */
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

const SNIPPETS = [
  { id: 1, name: 'Greeting', language: 'en', body: 'Hello', prompts: [], personal: false, version: 1 },
  { id: 2, name: 'VPN reset', language: null, body: 'Token for {{prompt.device}}', prompts: ['device'], personal: true, version: 3 }
];

beforeEach(() => {
  state.rows = [{ id: 'm1', created_at: '2026-10-08T07:00:00Z', kind: 'in', author: 'Ann', author_address: 'ann@example.test', body: 'VPN fails', conversation: 'C-7KQ2M4XD' }];
  state.calls = [];
  state.byId.mockClear();
  (window as any).appBuilderPageId = 42;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: any = {}) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    state.calls.push({ url, body });
    const json = url.includes('/render') ? { text: `Token for ${body.prompts.device} (${body.conversation})` } : SNIPPETS;
    return { ok: true, status: 200, json: async () => json } as any;
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete (window as any).appBuilderPageId;
});

test('A snippet with an asked value is filled for the conversation and inserted at the cursor, without sending', async () => {
  render(<ConversationComponent component={{ id: 'conv', type: 'conversation', properties: { queryName: 'q', workflowId: '9' } } as any} editMode={false} />);
  fireEvent.click(screen.getAllByRole('button', { name: 'Reply' })[0]);
  const box = screen.getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement;
  fireEvent.change(box, { target: { value: 'Hi Ann, ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Snippets' }));
  await waitFor(() => expect(screen.getByText('VPN reset')).toBeTruthy());
  expect(state.calls[0].url).toBe('/api/conversation-snippets?conversation=C-7KQ2M4XD&pageId=42');
  fireEvent.click(screen.getByText('VPN reset'));
  const device = screen.getByRole('textbox', { name: 'device' });
  fireEvent.change(device, { target: { value: 'Laptop 42' } });
  await act(async () => {
    fireEvent.keyDown(device, { key: 'Enter' });
  });
  await waitFor(() => expect(box.value).toBe('Hi Ann, Token for Laptop 42 (C-7KQ2M4XD)'));
  expect(state.calls[1].url).toBe('/api/conversation-snippets/2/render?pageId=42');
  expect(state.byId).not.toHaveBeenCalled();
});

test('No snippets for readers who see public entries only', () => {
  (window as any).__capiscoSimulatedRoles = ['USER'];
  render(<ConversationComponent component={{ id: 'conv', type: 'conversation', properties: { queryName: 'q', workflowId: '9', hideInternalForRoles: 'USER' } } as any} editMode={false} />);
  fireEvent.click(screen.getAllByRole('button', { name: 'Reply' })[0]);
  expect(screen.getByRole('textbox', { name: 'Message' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Snippets' })).toBeNull();
  delete (window as any).__capiscoSimulatedRoles;
});
