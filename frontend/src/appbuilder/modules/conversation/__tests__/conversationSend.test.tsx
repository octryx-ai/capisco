/** The widget end to end: a composer's Send starts the workflow with the mapped input, then the queries reload. */
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConversationComponent } from '../ConversationComponent';

const state = vi.hoisted(() => ({
  rows: [] as any[],
  run: vi.fn(async () => []),
  byId: vi.fn(async (..._args: any[]) => ({ success: true }) as any),
  byName: vi.fn(async (..._args: any[]) => ({ success: true }) as any),
  refresh: vi.fn(async () => undefined)
}));
const interpolate = (text: string, o: any = {}) => String(text).replace(/\{\{(\w+)\}\}/g, (_m, k) => String(o?.[k] ?? ''));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => interpolate(o?.defaultValue ?? k, o), i18n: { language: 'en' } })
}));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: () => ({ data: state.rows, row: state.rows[0], loading: false, error: null, exists: true, run: state.run, truncated: false })
}));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), user: { username: 'robin' } }) }));
vi.mock('../../../../services/WorkflowService', () => ({
  default: class {
    executeWorkflowById = state.byId;
    executeWorkflow = state.byName;
  }
}));
vi.mock('../../../utils/pageDataRefresh', () => ({ DATA_CHANGED_EVENT: 'appbuilder-data-changed', refreshPageData: state.refresh }));
vi.mock('../../../utils/notification', () => ({ showNotification: vi.fn() }));

const ROWS = [
  { id: 'm1', created_at: '2026-10-08T07:00:00Z', kind: 'in', author: 'Sam Lee', author_address: 'sam@example.com', subject: 'Login fails', body: 'It fails <img src=x onerror="alert(1)">' },
  { id: 'n1', created_at: '2026-10-08T08:00:00Z', kind: 'note', author: 'Robin', body: 'Secret internal remark' },
  { id: 'e1', created_at: '2026-10-09T08:00:00Z', kind: 'event', subject: 'Status changed to Open' }
];

const draw = (props: Record<string, unknown> = {}) =>
  render(<ConversationComponent component={{ id: 'conv', type: 'conversation', properties: { queryName: 'entries', workflowId: '12', ...props } } as any} editMode={false} />);

beforeEach(() => {
  state.rows = ROWS;
  [state.run, state.byId, state.byName, state.refresh].forEach(fn => fn.mockClear());
  state.byId.mockImplementation(async () => ({ success: true }));
  (window as any).appBuilderPageParams = { record_id: '4711' };
});
afterEach(() => {
  cleanup();
  delete (window as any).appBuilderPageParams;
  delete (window as any).__capiscoSimulatedRoles;
});

test('Reply + Ctrl+Enter starts the workflow with entry id, visibility, text, recipients and page parameter, then reloads', async () => {
  draw();
  fireEvent.click(screen.getAllByRole('button', { name: 'Reply' })[0]);
  const box = screen.getByRole('textbox', { name: 'Message' });
  fireEvent.change(box, { target: { value: 'Please try again' } });
  await act(async () => {
    fireEvent.keyDown(box, { key: 'Enter', ctrlKey: true });
  });
  await waitFor(() => expect(state.byId).toHaveBeenCalledTimes(1));
  const [id, input, options] = state.byId.mock.calls[0];
  expect(id).toBe('12');
  expect(input).toEqual({
    recordId: '4711', action: 'reply', entryId: 'm1', visibility: 'public', text: 'Please try again', recipients: ['sam@example.com'], subject: 'Re: Login fails'
  });
  expect(options).toMatchObject({ includeUserContext: true, user: { username: 'robin' } });
  await waitFor(() => expect(state.refresh).toHaveBeenCalledWith('conv'));
  expect(screen.queryByRole('textbox', { name: 'Message' })).toBeNull();
});

test('with page refresh off only the widget query reruns, and the page hears about the change', async () => {
  const heard = vi.fn();
  document.addEventListener('appbuilder-data-changed', heard);
  draw({ refreshQueries: false, workflowId: '', workflowName: 'post-entry' });
  fireEvent.click(screen.getAllByRole('button', { name: 'Add note' })[0]);
  fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: 'Checked' } });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  });
  await waitFor(() => expect(state.run).toHaveBeenCalledWith({ force: true }));
  expect(state.byName.mock.calls[0][0]).toBe('post-entry');
  expect(state.byName.mock.calls[0][1]).toMatchObject({ action: 'note', visibility: 'internal', recipients: [] });
  expect(state.refresh).not.toHaveBeenCalled();
  expect(heard).toHaveBeenCalled();
  document.removeEventListener('appbuilder-data-changed', heard);
});

test('a failed run keeps the composer open with the reason and reloads nothing', async () => {
  state.byId.mockImplementation(async () => ({ success: false, error: 'Mailbox not reachable' }));
  draw();
  fireEvent.click(screen.getByRole('button', { name: 'New message' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: 'Hello' } });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  });
  expect(await screen.findByText('Mailbox not reachable')).toBeTruthy();
  expect(state.refresh).not.toHaveBeenCalled();
  expect(state.run).not.toHaveBeenCalled();
});

test('an empty message or a missing recipient never reaches the workflow', async () => {
  draw();
  fireEvent.click(screen.getAllByRole('button', { name: 'Forward' })[0]);
  fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: 'FYI' } });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  });
  expect(screen.getByRole('alert').textContent).toBe('Add at least one recipient or make the message internal.');
  expect(state.byId).not.toHaveBeenCalled();
});

test('listed roles see no internal entries, no notes filter and no Add note', () => {
  (window as any).__capiscoSimulatedRoles = ['CUSTOMER'];
  draw({ hideInternalForRoles: 'customer' });
  expect(screen.queryByText('Secret internal remark')).toBeNull();
  expect(screen.queryByRole('button', { name: /^Notes/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Add note' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
  expect(screen.queryByRole('radiogroup', { name: 'Visibility' })).toBeNull();
});

test('other roles see the note tinted and labelled, events as lines, and bodies without markup', () => {
  const { container } = draw({ bodyFormat: 'markdown' });
  const note = container.querySelector('[data-entry-id="n1"]')!;
  expect(note.className).toContain('is-internal');
  expect(note.textContent).toContain('Internal');
  expect(container.querySelector('.apb-conv-event')!.textContent).toContain('Status changed to Open');
  expect(container.querySelector('img')).toBeNull();
  expect(container.textContent).toContain('<img src=x onerror="alert(1)">');
  fireEvent.click(screen.getByRole('button', { name: /^Events/ }));
  expect(container.querySelector('[data-entry-id="m1"]')).toBeNull();
});
