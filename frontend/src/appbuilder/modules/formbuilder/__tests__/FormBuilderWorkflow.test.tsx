import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useAppBuilderStore } from '../../../store';
import { FormBuilderComponent } from '../FormBuilderComponent';
import type { FormSchema } from '../types';
const { execute, auth, refresh } = vi.hoisted(() => ({
  execute: vi.fn(),
  refresh: vi.fn(),
  auth: { getBackendUrl: () => '/apps/test', getApiHeaders: () => ({}), user: { username: 'test' } }
}));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../../services/WorkflowService', () => ({
  default: class {
    executeWorkflow = execute;
    executeWorkflowById = execute;
  }
}));
vi.mock('../../../utils/pageParams', () => ({ refreshPageQueries: refresh }));
vi.mock('../../aggrid/components/WorkflowResultDialog', () => ({ WorkflowResultDialog: ({ result }: any) => <div role="status">{result.message}</div> }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o: any) => o?.defaultValue || k, i18n: { language: 'fr-CA' } }) }));
const row = (patch: any = {}) => ({ ticket_id: 'A', tenant_id: '57', source_fingerprint: 'a'.repeat(64), work_revision: 0, ...patch });
const schema: FormSchema = {
  workflowName: 'synthetic-ticket-work',
  submitLabel: 'Save note',
  exposeAsVariable: 'workResult',
  context: {
    queryName: 'work',
    keyFields: ['ticket_id', 'tenant_id', 'source_fingerprint'],
    revisionField: 'work_revision',
    matchParams: { ticket_id: 'ticketId', tenant_id: 'tenantId' }
  },
  refreshQueries: ['history'],
  fields: [
    { id: 'ticket_id', label: 'Ticket', type: 'hidden', contextField: 'ticket_id', required: true },
    { id: 'tenant_id', label: 'Tenant', type: 'hidden', contextField: 'tenant_id', required: true },
    { id: 'expected_revision', label: 'Revision', type: 'hidden', contextField: 'work_revision', required: true },
    { id: 'source_fingerprint', label: 'Source', type: 'hidden', contextField: 'source_fingerprint', required: true },
    { id: 'command_id', label: 'Command', type: 'hidden', generated: 'commandId' },
    { id: 'note', label: 'Note', type: 'textarea', required: true, maxLength: 4000 }
  ]
};
const component = (s = schema) => ({ id: 'work-form', type: 'formbuilder', content: '', properties: { schema: JSON.stringify(s) } }) as any;
const data = (rows: any[], patch: any = {}) =>
  act(() => useAppBuilderStore.getState().setQueryState('work', { data: rows, isLoading: false, error: null, ...patch } as any));
const changeParams = (patch: any) =>
  act(() => {
    (window as any).appBuilderPageParams = { ticketId: 'A', tenantId: '57', ...patch };
    document.dispatchEvent(new CustomEvent('page-param-changed'));
  });
beforeEach(() => {
  execute.mockReset();
  refresh.mockReset();
  refresh.mockResolvedValue(undefined);
  (window as any).appBuilderPageParams = { ticketId: 'A', tenantId: '57' };
  delete (window as any).workResult;
  act(() => useAppBuilderStore.getState().setPageQueries([{ name: 'work', kind: 'provider', providerId: 'synthetic', params: {} }] as any));
  data([row()]);
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
});
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
it('submits context revision zero, keeps a stable command ID after ambiguous network errors, and blocks synchronous double clicks', async () => {
  let reject!: any;
  execute.mockImplementation(
    () =>
      new Promise((_, r) => {
        reject = r;
      })
  );
  render(<FormBuilderComponent component={component()} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Call customer' } });
  save();
  save();
  expect(execute).toHaveBeenCalledTimes(1);
  const first = execute.mock.calls[0][1];
  expect(first).toEqual(
    expect.objectContaining({ ticket_id: 'A', tenant_id: '57', expected_revision: 0, note: 'Call customer', command_id: expect.any(String) })
  );
  await act(async () => reject(new Error('Connection lost')));
  execute.mockRejectedValue(new Error('Connection lost'));
  save();
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(2));
  expect(execute.mock.calls[1][1].command_id).toBe(first.command_id);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save note' })).not.toBeDisabled());
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Different intention' } });
  save();
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(3));
  expect(execute.mock.calls[2][1].command_id).not.toBe(first.command_id);
});
it('resets editable fields on a different tenant, source binding or revision and never submits stale membership', () => {
  render(<FormBuilderComponent component={component()} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Old note' } });
  data([row({ work_revision: 1 })]);
  expect(screen.getByLabelText('Note *')).toHaveValue('');
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'New note' } });
  changeParams({ tenantId: '58' });
  save();
  expect(execute).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Save note' })).toBeDisabled();
  data([row({ tenant_id: '58' })]);
  expect(screen.getByLabelText('Note *')).toHaveValue('');
});
it.each([{ isLoading: true }, { error: 'denied' }, { truncated: true }])('refuses pending/failed/incomplete current reads %j', patch => {
  render(<FormBuilderComponent component={component()} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Work' } });
  data([row()], patch);
  save();
  expect(execute).not.toHaveBeenCalled();
});
it('refreshes authoritative work/history after success and refuses another change until a new revision arrives', async () => {
  execute.mockResolvedValue({ success: true, data: { revision: 1 } });
  render(<FormBuilderComponent component={component()} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Work' } });
  save();
  await waitFor(() => expect(refresh).toHaveBeenCalledWith(['work', 'history']));
  expect(screen.getByRole('button', { name: 'Save note' })).toBeDisabled();
  save();
  expect(execute).toHaveBeenCalledTimes(1);
  data([row({ work_revision: 1 })]);
  expect(screen.getByRole('button', { name: 'Save note' })).not.toBeDisabled();
  expect(screen.getByLabelText('Note *')).toHaveValue('');
});
it('never exposes an old selection response into the next ticket', async () => {
  let resolve!: any;
  execute.mockImplementation(
    () =>
      new Promise(r => {
        resolve = r;
      })
  );
  render(<FormBuilderComponent component={component()} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Work' } });
  save();
  changeParams({ ticketId: 'B' });
  data([row({ ticket_id: 'B' })]);
  await act(async () => resolve({ success: true, data: { revision: 1 } }));
  expect((window as any).workResult).toBeUndefined();
  expect(refresh).not.toHaveBeenCalled();
});
it('uses the shared explicit UTC picker, sends an ISO instant, and validates enumerated choices', async () => {
  execute.mockResolvedValue({ success: true });
  const s: FormSchema = {
    ...schema,
    fields: [
      ...schema.fields.filter(f => f.id !== 'note'),
      { id: 'follow_up_at', label: 'Follow-up', type: 'datetime', datetimeValue: 'iso-utc', required: true },
      { id: 'status', label: 'Status', type: 'select', required: true, options: [{ value: 'ON_HOLD', label: 'On hold' }] }
    ]
  };
  render(<FormBuilderComponent component={component(s)} editMode={false} />);
  save();
  expect(execute).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Follow-up · UTC *'), { target: { value: '2026-10-25T02:30:00.075' } });
  fireEvent.change(screen.getByLabelText('Status *'), { target: { value: 'ON_HOLD' } });
  save();
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
  expect(execute.mock.calls[0][1].follow_up_at).toBe('2026-10-25T02:30:00.075Z');
});
it('timeZone shows and takes Paris wall clock, but submits the UTC instant', async () => {
  execute.mockResolvedValue({ success: true });
  const s: FormSchema = {
    ...schema,
    fields: [
      ...schema.fields.filter(f => f.id !== 'note'),
      { id: 'follow_up_at', label: 'Follow-up', type: 'datetime', datetimeValue: 'iso-utc', timeZone: 'Europe/Paris', required: true }
    ]
  };
  render(<FormBuilderComponent component={component(s)} editMode={false} />);
  const input = screen.getByLabelText('Follow-up · Europe/Paris *');
  fireEvent.change(input, { target: { value: '2026-11-03T09:30' } });
  expect(input).toHaveValue('2026-11-03T09:30');
  save();
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
  expect(execute.mock.calls[0][1].follow_up_at).toBe('2026-11-03T08:30:00.000Z');
});
it('Builder edit mode never starts a workflow', () => {
  render(<FormBuilderComponent component={component()} editMode />);
  save();
  expect(execute).not.toHaveBeenCalled();
});
it('does not expose a late response after unmount', async () => {
  let resolve!: any;
  execute.mockImplementation(
    () =>
      new Promise(r => {
        resolve = r;
      })
  );
  const view = render(<FormBuilderComponent component={component()} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Work' } });
  save();
  view.unmount();
  await act(async () => resolve({ success: true, data: { revision: 1 } }));
  expect((window as any).workResult).toBeUndefined();
  expect(refresh).not.toHaveBeenCalled();
});
it('does not treat an empty or unverified response as a successful save', async () => {
  execute.mockResolvedValue({ status: 'ok' });
  render(<FormBuilderComponent component={component()} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Work' } });
  save();
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('could not be verified'));
  expect(refresh).not.toHaveBeenCalled();
  expect((window as any).workResult).toBeUndefined();
});
it('preserves an accepted save when only the subsequent read fails', async () => {
  execute.mockResolvedValue({ success: true });
  refresh.mockRejectedValue(new Error('Read failed'));
  render(<FormBuilderComponent component={component()} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Work' } });
  save();
  await waitFor(() => expect(screen.getAllByRole('status').some(e => e.textContent?.startsWith('Saved.'))).toBe(true));
  expect(screen.getByRole('button', { name: 'Save note' })).toBeDisabled();
});

it('uses only currently loaded tenant-scoped recipient choices and invalidates a removed recipient', async () => {
  act(() =>
    useAppBuilderStore.getState().setPageQueries([
      { name: 'work', kind: 'provider', providerId: 'synthetic', params: {} },
      { name: 'recipients', kind: 'provider', providerId: 'synthetic-recipients', params: {} }
    ] as any)
  );
  data([row()]);
  const options = (rows: any[], patch: any = {}) =>
    act(() => useAppBuilderStore.getState().setQueryState('recipients', { data: rows, isLoading: false, error: null, ...patch } as any));
  options([{ value: 'agent', label: 'Eligible agent', ticket_id: 'A', tenant_id: '57' }]);
  const s: FormSchema = {
    ...schema,
    fields: [
      ...schema.fields.filter(f => f.id !== 'note'),
      {
        id: 'assignee',
        label: 'Assignee',
        type: 'select',
        required: true,
        optionsQuery: 'recipients',
        optionsContextMatch: { ticket_id: 'ticket_id', tenant_id: 'tenant_id' }
      }
    ]
  };
  render(<FormBuilderComponent component={component(s)} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Assignee *'), { target: { value: 'agent' } });
  options([{ value: 'other', label: 'Other agent', ticket_id: 'A', tenant_id: '57' }]);
  save();
  expect(execute).not.toHaveBeenCalled();
  options([{ value: 'agent', label: 'Foreign agent', ticket_id: 'A', tenant_id: '58' }]);
  expect(screen.getByRole('button', { name: 'Save note' })).toBeDisabled();
  options([{ value: 'agent', label: 'Eligible agent', ticket_id: 'A', tenant_id: '57' }]);
  execute.mockResolvedValue({ success: true });
  save();
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
  expect(execute.mock.calls[0][1].assignee).toBe('agent');
});

it('single-row workbasket actions reject multi-selection and old page/table ownership', async () => {
  const { announceSelection, clearSelection } = await import('../../../utils/selection');
  (window as any).appBuilderPageId = 78;
  const selected = { ticket_ref: 'A', tenantid: '57' };
  act(() => announceSelection([selected], 'ticket-grid'));
  const s: FormSchema = {
    ...schema,
    context: { ...schema.context!, matchParams: {}, selection: { owner: 'ticket-grid', matchFields: { ticket_id: 'ticket_ref', tenant_id: 'tenantid' } } }
  };
  render(<FormBuilderComponent component={component(s)} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Old draft' } });
  act(() => announceSelection([selected, { ticket_ref: 'B', tenantid: '57' }], 'ticket-grid'));
  save();
  expect(execute).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Save note' })).toBeDisabled();
  act(() => announceSelection([selected], 'ticket-grid'));
  expect(screen.getByLabelText('Note *')).toHaveValue('');
  act(() => announceSelection([selected], 'other-grid'));
  save();
  expect(execute).not.toHaveBeenCalled();
  act(() => clearSelection());
});
it('retains an unsaved draft across a temporary refresh of the identical source revision', () => {
  render(<FormBuilderComponent component={component()} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Unsaved draft' } });
  data([row()], { isLoading: true });
  expect(screen.getByRole('button', { name: 'Save note' })).toBeDisabled();
  expect(screen.getByLabelText('Note *')).toHaveValue('Unsaved draft');
  data([row()]);
  expect(screen.getByLabelText('Note *')).toHaveValue('Unsaved draft');
  data([row({ work_revision: 1 })]);
  expect(screen.getByLabelText('Note *')).toHaveValue('');
});

it('keeps the accepted result visible while the same ticket refreshes to a newer revision', async () => {
  execute.mockResolvedValue({ success: true });
  refresh.mockImplementation(async () => {
    data([row()], { isLoading: true });
    data([row({ work_revision: 1 })]);
  });
  render(<FormBuilderComponent component={component()} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Work' } });
  save();
  await waitFor(() => expect(screen.getAllByRole('status').some(e => e.textContent?.includes('ran successfully'))).toBe(true));
  expect(screen.getByLabelText('Note *')).toHaveValue('');
});
it('shows multi-select choices in the viewer language like every other choice (t: keys resolved)', () => {
  const withChoices = {
    ...schema,
    fields: [...schema.fields, { id: 'wrong_parts', label: 'Wrong', type: 'multiselect', options: [{ value: 'decision', label: 't:orderForm.ws.decision' }] }]
  } as FormSchema;
  render(<FormBuilderComponent component={component(withChoices)} editMode={false} />);
  expect(screen.getByRole('button', { name: 'orderForm.ws.decision' })).toBeTruthy();
  expect(screen.queryByText('t:orderForm.ws.decision')).toBeNull();
});

it('labels a field from the context row, hides it without that text, and answers a select shown as buttons', async () => {
  execute.mockResolvedValue({ success: true });
  const yesNo = [
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
    { value: 'unknown', label: 'Unknown' }
  ];
  const s: FormSchema = {
    ...schema,
    fields: [
      ...schema.fields.filter(f => f.id !== 'note'),
      { id: 'q1', label: 'Question 1', type: 'select', display: 'buttons', options: yesNo, labelContextField: 'q1_text', hideWithoutContextLabel: true },
      {
        id: 'q2',
        label: 'Question 2',
        type: 'select',
        display: 'buttons',
        options: yesNo,
        labelContextField: 'q2_text',
        hideWithoutContextLabel: true,
        required: true
      }
    ]
  };
  data([row({ q1_text: 'Did you place this order?', q2_text: '' })]);
  render(<FormBuilderComponent component={component(s)} editMode={false} />);
  expect(screen.getByText('Did you place this order?')).toBeInTheDocument();
  expect(screen.queryByText('Question 2')).toBeNull();
  fireEvent.click(screen.getByRole('radio', { name: 'No' }));
  expect(screen.getByRole('radio', { name: 'No' })).toHaveAttribute('aria-checked', 'true');
  save();
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
  expect(execute.mock.calls[0][1]).toEqual(expect.objectContaining({ q1: 'no' }));
});
it('translateLabel shows a generated context label in the viewer language, sends the original, and falls back to it', async () => {
  execute.mockResolvedValue({ success: true });
  const fetchMock = vi.fn(async (_url: string, init: any) => {
    const { texts } = JSON.parse(init.body);
    if (texts.includes('Was the delivery on time?')) throw new Error('offline');
    return {
      ok: true,
      json: async () => ({
        translations: texts.map((x: string) => (x === 'Did you order 3 items from Example Shop?' ? 'Avez-vous commandé 3 articles chez Example Shop ?' : null))
      })
    };
  });
  vi.stubGlobal('fetch', fetchMock);
  try {
    const yesNo = [
      { value: 'yes', label: 'Yes' },
      { value: 'no', label: 'No' }
    ];
    const s: FormSchema = {
      ...schema,
      fields: [
        ...schema.fields.filter(f => f.id !== 'note'),
        { id: 'q1_text', label: 'q1', type: 'hidden', contextField: 'q1_text' },
        {
          id: 'q1',
          label: 'Question 1',
          type: 'select',
          display: 'buttons',
          options: yesNo,
          labelContextField: 'q1_text',
          hideWithoutContextLabel: true,
          translateLabel: true
        }
      ]
    };
    data([row({ q1_text: 'Did you order 3 items from Example Shop?' })]);
    render(<FormBuilderComponent component={component(s)} editMode={false} />);
    expect(await screen.findByText('Avez-vous commandé 3 articles chez Example Shop ?')).toBeInTheDocument();
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(fetchMock.mock.calls[0][0]).toContain('/api/i18n/content/translate');
    expect(body).toEqual({ texts: ['Did you order 3 items from Example Shop?'], language: 'fr' });
    fireEvent.click(screen.getByRole('radio', { name: 'Yes' }));
    save();
    await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
    expect(execute.mock.calls[0][1]).toEqual(expect.objectContaining({ q1: 'yes', q1_text: 'Did you order 3 items from Example Shop?' }));
    cleanup();
    data([row({ q1_text: 'Was the delivery on time?', work_revision: 1 })]);
    render(<FormBuilderComponent component={component(s)} editMode={false} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Was the delivery on time?')).toBeInTheDocument();
  } finally {
    vi.unstubAllGlobals();
  }
});
it('submitActions: one button per action, each submits at once with its own values; the optional field goes along', async () => {
  execute.mockResolvedValue({ success: true });
  const s: FormSchema = {
    ...schema,
    submitActions: [
      { label: 'Start analysis', values: { kind: 'analysis' } },
      { label: 'Create ticket', values: { kind: 'ticket' } },
      { label: 'Bound field', values: { ticket_id: 'X' } }
    ],
    fields: [
      ...schema.fields.filter(f => f.id !== 'note'),
      { id: 'kind', label: 'kind', type: 'hidden', defaultValue: 'analysis' },
      { id: 'reason', label: 'Reason (optional)', type: 'text', required: false, maxLength: 500 }
    ]
  };
  render(<FormBuilderComponent component={component(s)} editMode={false} />);
  // the one submit button gives way; an action naming a context-bound field is not offered
  expect(screen.queryByRole('button', { name: 'Save note' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Bound field' })).toBeNull();
  fireEvent.change(screen.getByLabelText('Reason (optional)'), { target: { value: 'customer called' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create ticket' }));
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
  expect(execute.mock.calls[0][1]).toEqual(expect.objectContaining({ kind: 'ticket', reason: 'customer called', ticket_id: 'A', tenant_id: '57' }));
});
