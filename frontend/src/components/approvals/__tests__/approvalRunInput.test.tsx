/**
 * The approver sees the workflow input that was captured with the request (page parameters already filled in), both
 * in the opened row and in the approve dialog, before anything runs.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ApprovalQueue from '../ApprovalQueue';

// Stable across renders, as the real hooks are: the queue reloads whenever t or getApiHeaders changes.
const stable = vi.hoisted(() => ({
  translation: {
    t: (key: string, options?: any) => (typeof options === 'string' ? options : options?.defaultValue ?? key),
    i18n: { language: 'en' }
  },
  outlet: {},
  auth: { getApiHeaders: () => ({}) }
}));

vi.mock('react-i18next', () => ({ useTranslation: () => stable.translation }));
vi.mock('react-router-dom', () => ({ useOutletContext: () => stable.outlet }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => stable.auth }));

const LABEL = 'Workflow input (runs exactly like this once approved)';

const entry = {
  id: 12,
  pageId: 3,
  buttonId: 'close',
  buttonLabel: 'Close record',
  actionType: 'workflow',
  requestedBy: 'requester',
  requestedAt: '2026-12-05T10:00:00',
  status: 'PENDING',
  canDecide: true,
  own: false,
  payloadJson: JSON.stringify({
    rows: [],
    inputs: { note: 'checked' },
    workflowInput: { note: 'checked', recordId: 'R-7', action: 'close', rows: [], rowCount: 0 }
  })
};

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([entry]), { status: 200 })));
});
afterEach(() => vi.unstubAllGlobals());

test('the opened request shows the captured workflow input apart from the request data', async () => {
  const { container } = render(<ApprovalQueue />);
  await waitFor(() => expect(screen.getByText('Close record')).toBeInTheDocument());

  fireEvent.click(container.querySelector('tbody button') as HTMLElement);

  const runInput = screen.getByLabelText(LABEL);
  expect(JSON.parse(runInput.textContent || '{}')).toEqual({ note: 'checked', recordId: 'R-7', action: 'close', rows: [], rowCount: 0 });
  expect(screen.getByText(/"note": "checked"/, { selector: 'pre:not([aria-label])' }).textContent).not.toContain('workflowInput');
});

test('the approve dialog shows what will run before the approver confirms', async () => {
  render(<ApprovalQueue />);
  await waitFor(() => expect(screen.getByText('Close record')).toBeInTheDocument());

  fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

  const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByLabelText(LABEL).textContent).toContain('"recordId": "R-7"');
});
