import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useAppBuilderStore } from '../../../store';
import { FormBuilderComponent } from '../FormBuilderComponent';
import { CLOSE_DRAWER_EVENT, DrawerBindingContext } from '../../../utils/drawerContext';
import type { FormSchema } from '../types';

// The workflow call is the network boundary (WorkflowService, axios underneath); the page reload is observed.
const { execute, auth, refresh, toast } = vi.hoisted(() => ({
  execute: vi.fn(),
  refresh: vi.fn(),
  toast: vi.fn(),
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
vi.mock('../../../utils/toast', () => ({ showToast: toast }));
vi.mock('../../aggrid/components/WorkflowResultDialog', () => ({ WorkflowResultDialog: ({ result }: any) => <div role="status">{result.message}</div> }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o: any) => o?.defaultValue || k }) }));

const schema = (patch: Partial<FormSchema> = {}): FormSchema => ({
  workflowName: 'record_merge',
  submitLabel: 'Link',
  cancelLabel: 'Cancel',
  context: { queryName: 'pair', keyFields: ['pair_id'], revisionField: 'revision', matchParams: { pair_id: 'pairId' } },
  refreshQueries: ['candidates'],
  fields: [
    { id: 'pair_id', label: 'Pair', type: 'hidden', contextField: 'pair_id', required: true },
    { id: 'note', label: 'Note', type: 'text' }
  ],
  ...patch
});
const form = (s: FormSchema, drawer: string | null = 'link-drawer') => {
  const body = (
    <FormBuilderComponent
      component={{ id: 'link-form', type: 'formbuilder', content: '', properties: { schema: JSON.stringify(s) } } as any}
      editMode={false}
    />
  );
  return render(drawer ? <DrawerBindingContext.Provider value={{ id: drawer, data: null }}>{body}</DrawerBindingContext.Provider> : body);
};
const closes: any[] = [];
const onClose = (e: Event) => closes.push((e as CustomEvent).detail);
beforeEach(() => {
  execute.mockReset();
  refresh.mockReset();
  toast.mockReset();
  closes.length = 0;
  document.addEventListener(CLOSE_DRAWER_EVENT, onClose);
  (window as any).appBuilderPageParams = { pairId: 'P-2' };
  act(() => useAppBuilderStore.getState().setPageQueries([{ name: 'pair', kind: 'provider', providerId: 'synthetic', params: {} }] as any));
  act(() => useAppBuilderStore.getState().setQueryState('pair', { data: [{ pair_id: 'P-2', revision: 3 }], isLoading: false, error: null } as any));
});
afterEach(() => {
  cleanup();
  document.removeEventListener(CLOSE_DRAWER_EVENT, onClose);
  act(() => useAppBuilderStore.getState().resetPageQueries());
  delete (window as any).appBuilderPageParams;
});

it('closes the drawer it sits in after a successful submit, only once context and refreshQueries were reloaded', async () => {
  let reloaded!: () => void;
  refresh.mockImplementation(
    () =>
      new Promise<void>(r => {
        reloaded = r;
      })
  );
  execute.mockResolvedValue({ success: true, workflowName: 'record_merge' });
  form(schema({ closeDrawerOnSuccess: true }));
  fireEvent.click(screen.getByRole('button', { name: 'Link' }));
  await waitFor(() => expect(refresh).toHaveBeenCalledWith(['pair', 'candidates']));
  expect(closes).toEqual([]);
  await act(async () => reloaded());
  expect(closes).toEqual([{ target: 'link-drawer' }]);
  // The form leaves with the drawer: the outcome is a toast, not a dialog inside it.
  expect(toast).toHaveBeenCalledWith(expect.stringMatching(/ran successfully/), 'success');
  expect(screen.queryByText(/ran successfully/)).toBeNull();
  expect(execute.mock.calls[0][1]).toEqual(expect.objectContaining({ pair_id: 'P-2' }));
});

it('a failed submit keeps the drawer open and shows the error; Cancel closes without submitting', async () => {
  execute.mockResolvedValue({ success: false, error: 'Pair already linked' });
  form(schema({ closeDrawerOnSuccess: 'split-drawer' }), null);
  fireEvent.click(screen.getByRole('button', { name: 'Link' }));
  await waitFor(() => expect(screen.getByText('Pair already linked')).toBeTruthy());
  expect(closes).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(closes).toEqual([{ target: 'split-drawer' }]);
  expect(execute).toHaveBeenCalledTimes(1);
});

it('without closeDrawerOnSuccess nothing changes: no cancel button, no close event, the result dialog stays', async () => {
  execute.mockResolvedValue({ success: true, workflowName: 'record_merge' });
  refresh.mockResolvedValue(undefined);
  form(schema());
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Link' }));
  await waitFor(() => expect(screen.getByText(/ran successfully/)).toBeTruthy());
  expect(closes).toEqual([]);
  expect(toast).not.toHaveBeenCalled();
});

it('a form without a record context still reloads its refreshQueries before the drawer closes', async () => {
  let reloaded!: () => void;
  refresh.mockImplementation(
    () =>
      new Promise<void>(r => {
        reloaded = r;
      })
  );
  execute.mockResolvedValue({ success: true, workflowName: 'record_merge' });
  form(
    schema({ context: undefined, refreshQueries: ['status', 'candidates'], closeDrawerOnSuccess: true, fields: [{ id: 'note', label: 'Note', type: 'text' }] })
  );
  fireEvent.click(screen.getByRole('button', { name: 'Link' }));
  await waitFor(() => expect(refresh).toHaveBeenCalledWith(['status', 'candidates']));
  expect(closes).toEqual([]);
  await act(async () => reloaded());
  expect(closes).toEqual([{ target: 'link-drawer' }]);
});
