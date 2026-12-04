import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useAppBuilderStore } from '../../../store';
import { FormBuilderProperties } from '../FormBuilderProperties';
const { auth } = vi.hoisted(() => ({ auth: { getBackendUrl: () => '/apps/test', getApiHeaders: () => ({}) } }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../../services/WorkflowService', () => ({
  default: class {
    getAllWorkflows = async () => [{ id: 17, name: 'Synthetic ticket work' }];
  }
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o: any) => o?.defaultValue || k }) }));
function Harness({ changed = vi.fn(), schema = { fields: [] } }: any) {
  const [c, setC] = useState({ id: 'test', type: 'formbuilder', properties: { schema: JSON.stringify(schema) } });
  return (
    <FormBuilderProperties
      component={c as any}
      containerId="c"
      onUpdateComponent={(_a, _b, patch) => {
        changed(JSON.parse(patch.properties.schema));
        setC({ ...c, ...patch });
      }}
    />
  );
}
beforeEach(() => act(() => useAppBuilderStore.getState().setPageQueries([{ name: 'work', kind: 'provider', providerId: 'synthetic', params: {} }] as any)));
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
});
it('selects workflows by stable ID while keeping legacy name-only configurations visible', async () => {
  const changed = vi.fn();
  render(<Harness changed={changed} />);
  await waitFor(() => expect(screen.getByRole('option', { name: 'Synthetic ticket work' })).toBeTruthy());
  fireEvent.change(screen.getByLabelText('Workflow (run on submit)'), { target: { value: '17' } });
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ workflowId: '17' }));
  expect(changed.mock.calls.at(-1)[0].workflowName).toBeUndefined();
});
it('exposes complete source context, revision and membership configuration as ordinary property controls', () => {
  const changed = vi.fn();
  render(<Harness changed={changed} />);
  fireEvent.change(screen.getByLabelText('Context query'), { target: { value: 'work' } });
  expect(screen.getByLabelText('Revision field')).toHaveValue('revision');
  fireEvent.change(screen.getByLabelText('Identity fields (comma separated)'), { target: { value: 'ticket_id,tenant_id' } });
  fireEvent.change(screen.getByLabelText('Selection binding (source field=page parameter)'), { target: { value: 'ticket_id=ticketId, tenant_id=tenantId' } });
  fireEvent.blur(screen.getByLabelText('Selection binding (source field=page parameter)'));
  expect(changed.mock.calls.at(-1)[0].context).toEqual({
    queryName: 'work',
    keyFields: ['ticket_id', 'tenant_id'],
    revisionField: 'revision',
    minRevision: 0,
    matchParams: { ticket_id: 'ticketId', tenant_id: 'tenantId' }
  });
});
it('lets the author configure UTC selection and clears an incompatible contract on type changes', () => {
  const changed = vi.fn();
  render(<Harness changed={changed} schema={{ fields: [{ id: 'reminder', label: 'Reminder', type: 'datetime' }] }} />);
  fireEvent.click(screen.getByLabelText('Display UTC and send ISO timestamp'));
  expect(changed.mock.calls.at(-1)[0].fields[0].datetimeValue).toBe('iso-utc');
  const types = screen.getAllByRole('combobox').find(e => (e as HTMLSelectElement).value === 'datetime')!;
  fireEvent.change(types, { target: { value: 'text' } });
  expect(changed.mock.calls.at(-1)[0].fields[0].datetimeValue).toBeUndefined();
});
