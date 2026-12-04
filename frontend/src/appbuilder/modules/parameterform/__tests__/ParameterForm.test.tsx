import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useAppBuilderStore } from '../../../store';
import { setPageParam } from '../../../utils/pageParams';
import { ParameterFormComponent } from '../ParameterFormComponent';
import { ParameterFormProperties } from '../ParameterFormProperties';
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, options?: any) => key.replace('{{number}}', String(options?.number || '')), i18n: { language: 'en' } })
}));
const fields = [
  { name: 'count', label: 'Count', type: 'integer', required: true, defaultValue: '0', maxLength: 200 },
  { name: 'dryRun', label: 'Dry run', type: 'boolean', required: true, defaultValue: 'false', maxLength: 200 },
  { name: 'scope', label: 'Scope', type: 'enum', required: true, options: ['quick', 'full'], defaultValue: '', maxLength: 200 }
];
const row = (patch: Record<string, unknown> = {}) => ({
  jobId: 'A',
  revision: 1,
  enabled: true,
  canRun: true,
  parameterSchema: JSON.stringify(fields),
  ...patch
});
const widget = (patch: Record<string, unknown> = {}) =>
  ({
    id: 'params-form',
    type: 'parameterform',
    content: '',
    properties: { queryName: 'jobs', selectionParam: 'jobId', stateName: 'jobParams', enabledField: 'enabled', canRunField: 'canRun', ...patch }
  }) as any;
const data = (rows: any[], patch: Record<string, unknown> = {}) =>
  act(() => useAppBuilderStore.getState().setQueryState('jobs', { data: rows, isLoading: false, error: null, ...patch } as any));
const published = () => ({ value: (window as any).appBuilderActionInputs.jobParams, valid: useAppBuilderStore.getState().variables.jobParamsValid });
beforeEach(() => {
  (window as any).appBuilderPageParams = {};
  (window as any).appBuilderActionInputs = {};
  (window as any).appBuilderInputs = {};
  window.history.replaceState(null, '', '/');
  act(() => useAppBuilderStore.getState().setPageQueries([{ name: 'jobs', kind: 'provider', providerId: 'jobs.list', params: {} }] as any));
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
});
it('shows typed fields, keeps default zero/false, gates required selection and emits only typed JSON', () => {
  data([row()]);
  act(() => setPageParam('jobId', 'A'));
  render(<ParameterFormComponent component={widget()} editMode={false} />);
  expect((screen.getByLabelText('Count *') as HTMLInputElement).value).toBe('0');
  expect((screen.getByLabelText('Dry run *') as HTMLSelectElement).value).toBe('false');
  expect(published()).toEqual({ value: '', valid: false });
  fireEvent.change(screen.getByLabelText('Scope *'), { target: { value: 'quick' } });
  expect(published()).toEqual({ value: '{"count":0,"dryRun":false,"scope":"quick"}', valid: true });
  fireEvent.change(screen.getByLabelText('Count *'), { target: { value: '1.5' } });
  expect(published()).toEqual({ value: '', valid: false });
});
it('resets edited values on selection or revision and clears publication on unmount', () => {
  data([row(), row({ jobId: 'B' })]);
  act(() => setPageParam('jobId', 'A'));
  const view = render(<ParameterFormComponent component={widget()} editMode={false} />);
  fireEvent.change(screen.getByLabelText('Scope *'), { target: { value: 'full' } });
  fireEvent.change(screen.getByLabelText('Count *'), { target: { value: '9' } });
  act(() => setPageParam('jobId', 'B'));
  expect((screen.getByLabelText('Count *') as HTMLInputElement).value).toBe('0');
  expect(published().valid).toBe(false);
  fireEvent.change(screen.getByLabelText('Count *'), { target: { value: '7' } });
  data([row({ jobId: 'B', revision: 2 })]);
  expect((screen.getByLabelText('Count *') as HTMLInputElement).value).toBe('0');
  view.unmount();
  expect((window as any).appBuilderActionInputs.jobParams).toBeUndefined();
  expect(useAppBuilderStore.getState().variables.jobParamsValid).toBeUndefined();
});
it.each([{ canRun: false }, { enabled: false }, { revision: undefined }, { parameterSchema: 'broken' }])(
  'fails closed for changed permissions/revision/schema %j',
  patch => {
    data([row({ parameterSchema: '[]' })]);
    act(() => setPageParam('jobId', 'A'));
    render(<ParameterFormComponent component={widget()} editMode={false} />);
    expect(published().valid).toBe(true);
    data([row(patch)]);
    expect(published()).toEqual({ value: '', valid: false });
    expect(screen.getByRole('status')).toBeTruthy();
  }
);
it('fails closed during loading, errors, ambiguous or truncated sources without making any request', () => {
  const fetch = vi.spyOn(window, 'fetch');
  data([row({ parameterSchema: '[]' })]);
  act(() => setPageParam('jobId', 'A'));
  render(<ParameterFormComponent component={widget()} editMode={false} />);
  for (const patch of [{ isLoading: true }, { error: 'unavailable' }, { truncated: true }]) {
    data([row({ parameterSchema: '[]' })], patch);
    expect(published().valid).toBe(false);
  }
  data([row(), row()]);
  expect(published().valid).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
  fetch.mockRestore();
});
it('schema mode lets administrators define typed parameters without JSON and keeps invalid definitions gated', () => {
  render(<ParameterFormComponent component={widget({ mode: 'schema', queryName: '', schema: '[]' })} editMode={false} />);
  expect(published()).toEqual({ value: '[]', valid: true });
  fireEvent.click(screen.getByRole('button', { name: 'parameterform.add' }));
  expect(published().valid).toBe(false);
  fireEvent.change(screen.getByLabelText('parameterform.name'), { target: { value: 'safe' } });
  fireEvent.change(screen.getByLabelText('parameterform.label'), { target: { value: 'Safe' } });
  expect(published().valid).toBe(true);
  expect(JSON.parse(published().value)[0].name).toBe('safe');
  expect(screen.queryByRole('textbox', { name: /JSON/ })).toBeNull();
});
it('never publishes action values from Builder edit mode', () => {
  data([row({ parameterSchema: '[]' })]);
  act(() => setPageParam('jobId', 'A'));
  render(<ParameterFormComponent component={widget()} editMode />);
  expect((window as any).appBuilderActionInputs.jobParams).toBeUndefined();
  expect(useAppBuilderStore.getState().variables.jobParamsValid).toBeUndefined();
});
it('exposes a visual static schema editor in Builder properties', () => {
  const update = vi.fn();
  render(<ParameterFormProperties component={widget({ queryName: '', schema: '[]' })} containerId="c" onUpdateComponent={update} />);
  fireEvent.click(screen.getByRole('button', { name: 'parameterform.add' }));
  expect(update).toHaveBeenCalled();
  expect(update.mock.calls[0][2].properties.schema).toContain('"type":"string"');
});
it('admin schema edits reset only on configured context, not unrelated job selection', () => {
  const view = render(<ParameterFormComponent component={widget({ mode: 'schema', queryName: '', schema: '[]', resetKey: 'dagA' })} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'parameterform.add' }));
  fireEvent.change(screen.getByLabelText('parameterform.name'), { target: { value: 'safe' } });
  fireEvent.change(screen.getByLabelText('parameterform.label'), { target: { value: 'Safe' } });
  act(() => setPageParam('jobId', 'other'));
  expect(JSON.parse(published().value)[0].name).toBe('safe');
  view.rerender(<ParameterFormComponent component={widget({ mode: 'schema', queryName: '', schema: '[]', resetKey: 'dagB' })} editMode={false} />);
  expect(published()).toEqual({ value: '[]', valid: true });
});
it('renders invalid authored property schemas safely without interpreting arbitrary object shapes', () => {
  render(<ParameterFormProperties component={widget({ queryName: '', schema: '{"not":"an array"}' })} containerId="c" onUpdateComponent={vi.fn()} />);
  expect(screen.getByRole('alert').textContent).toBe('parameterform.schemaInvalid');
  expect(screen.getByRole('button', { name: 'parameterform.add' })).toBeTruthy();
});

it('does not publish an invalid initial schema as an empty declaration; explicit valid edits repair it', () => {
  render(<ParameterFormComponent component={widget({ mode: 'schema', queryName: '', schema: 'malformed' })} editMode={false} />);
  expect(published()).toEqual({ value: '', valid: false });
  expect(screen.getByRole('status').textContent).toBe('parameterform.schemaInvalid');
  fireEvent.click(screen.getByRole('button', { name: 'parameterform.add' }));
  expect(published().valid).toBe(false);
  fireEvent.change(screen.getByLabelText('parameterform.name'), { target: { value: 'safe' } });
  fireEvent.change(screen.getByLabelText('parameterform.label'), { target: { value: 'Safe' } });
  expect(published().valid).toBe(true);
  expect(JSON.parse(published().value)).toEqual([{ name: 'safe', label: 'Safe', type: 'string', required: false, defaultValue: '', maxLength: 200 }]);
});
it('uses the declared parameter name when the server-optional label is absent', () => {
  data([row({ parameterSchema: JSON.stringify([{ name: 'scope', label: null, type: 'string', required: false, defaultValue: 'quick', maxLength: 200 }]) })]);
  act(() => setPageParam('jobId', 'A'));
  render(<ParameterFormComponent component={widget()} editMode={false} />);
  expect((screen.getByLabelText('scope') as HTMLInputElement).value).toBe('quick');
  expect(published().valid).toBe(true);
});
