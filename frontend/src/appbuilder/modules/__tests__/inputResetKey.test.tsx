import React from 'react';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {InputComponent} from '../input/InputComponent';
import {SelectComponent} from '../select/SelectComponent';
import {CheckboxComponent} from '../checkbox/CheckboxComponent';
import {InputProperties} from '../input/InputProperties';
import {SelectProperties} from '../select/SelectProperties';
import {CheckboxProperties} from '../checkbox/CheckboxProperties';
import {BoundRender} from '../../components/canvas/BoundRender';
import {InputModule} from '../input';
import {useAppBuilderStore} from '../../store';

const language = vi.hoisted(() => ({t: (key: string, options?: any) => options?.defaultValue || key}));
vi.mock('react-i18next', () => ({useTranslation: () => language}));

const props = (id: string, type: string, properties: Record<string, unknown>) => ({
  component: {id, type, content: '', properties}, editMode: false
} as any);
const sourceA = 'connector.a.dag-runs';
const sourceB = 'connector.b.dag-runs';
const options = JSON.stringify([sourceA, sourceB]);
const published: {name: string; value: unknown}[] = [];
const observe = (event: Event) => published.push((event as CustomEvent).detail);

beforeEach(() => {
  useAppBuilderStore.getState().resetPageQueries();
  const w = window as any;
  w.appBuilderInputs = {};
  w.appBuilderActionInputs = {};
  w.appBuilderPageParams = {};
  window.history.replaceState({}, '', '/');
  document.addEventListener('appbuilder-input-changed', observe);
  published.length = 0;
});
afterEach(() => {
  cleanup();
  document.removeEventListener('appbuilder-input-changed', observe);
  useAppBuilderStore.getState().resetPageQueries();
});

function Form({resetKey}: {resetKey?: string}) {
  const context = resetKey === undefined ? {} : {resetKey};
  return <>
    <InputComponent {...props('task', 'input', {stateName: 'task', defaultValue: '', ...context})}/>
    <SelectComponent {...props('tenant', 'select', {stateName: 'tenant', defaultValue: '57', options: '["57","58"]', ...context})}/>
    <SelectComponent {...props('source', 'select', {stateName: 'source', pageParam: 'readSource', defaultValue: sourceA, options, ...context})}/>
    <CheckboxComponent {...props('readOnly', 'checkbox', {label: 'Read only', stateName: 'readOnly', defaultValue: true, ...context})}/>
    <InputComponent {...props('foreign', 'input', {stateName: 'foreign', defaultValue: 'original'})}/>
  </>;
}

function makeDirty() {
  fireEvent.change(screen.getAllByRole('textbox')[0], {target: {value: 'job-a-task'}});
  fireEvent.change(screen.getAllByRole('combobox')[0], {target: {value: '58'}});
  fireEvent.change(screen.getAllByRole('combobox')[1], {target: {value: sourceB}});
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.change(screen.getAllByRole('textbox')[1], {target: {value: 'keep me'}});
}

it('resets dirty real widgets on A→B with identical defaults, including false→true and the source page parameter', () => {
  const view = render(<Form resetKey="job-a:1"/>);
  makeDirty();
  expect((window as any).appBuilderActionInputs).toMatchObject({task: 'job-a-task', tenant: '58', source: sourceB, readOnly: false});
  published.length = 0;
  view.rerender(<Form resetKey="job-b:1"/>);
  expect(screen.getAllByRole('textbox')[0]).toHaveValue('');
  expect(screen.getAllByRole('combobox')[0]).toHaveValue('57');
  expect(screen.getAllByRole('combobox')[1]).toHaveValue(sourceA);
  expect(screen.getByRole('checkbox')).toBeChecked();
  expect((window as any).appBuilderActionInputs).toMatchObject({task: '', tenant: '57', source: sourceA, readOnly: true, foreign: 'keep me'});
  expect((window as any).appBuilderInputs).toMatchObject({task: '', tenant: '57', source: sourceA, readOnly: true});
  expect((window as any).appBuilderPageParams.readSource).toBe(sourceA);
  expect(new URL(window.location.href).searchParams.get('readSource')).toBe(sourceA);
  expect(published).toEqual(expect.arrayContaining([{componentId: 'task', name: 'task', value: ''},
    {componentId: 'tenant', name: 'tenant', value: '57'}, {componentId: 'source', name: 'source', value: sourceA},
    {componentId: 'readOnly', name: 'readOnly', value: true}]));
  expect(published.some(event => event.name === 'foreign')).toBe(false);
});

it.each([undefined, 'job-a:1'])('keeps dirty fields on rerender without a reset-key change (%s)', resetKey => {
  const view = render(<Form resetKey={resetKey}/>);
  makeDirty();
  published.length = 0;
  view.rerender(<Form resetKey={resetKey}/>);
  expect(screen.getAllByRole('textbox')[0]).toHaveValue('job-a-task');
  expect(screen.getAllByRole('combobox')[0]).toHaveValue('58');
  expect(screen.getAllByRole('combobox')[1]).toHaveValue(sourceB);
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  expect(published).toEqual([]);
});

it('clears an old selected URL/page parameter when the new context has an empty source default', () => {
  const field = (resetKey: string) => <SelectComponent {...props('source', 'select', {
    stateName: 'source', pageParam: 'readSource', defaultValue: '', options, resetKey
  })}/>;
  const view = render(field('job-a'));
  fireEvent.change(screen.getByRole('combobox'), {target: {value: sourceA}});
  view.rerender(field('job-b'));
  expect(screen.getByRole('combobox')).toHaveValue('');
  expect((window as any).appBuilderActionInputs.source).toBe('');
  expect((window as any).appBuilderPageParams).not.toHaveProperty('readSource');
  expect(new URL(window.location.href).searchParams.has('readSource')).toBe(false);
});

it('retains the existing URL priority when resetKey is absent', () => {
  (window as any).appBuilderPageParams = {readSource: sourceA};
  const field = (defaultValue: string) => <SelectComponent {...props('source', 'select', {
    stateName: 'source', pageParam: 'readSource', defaultValue, options
  })}/>;
  const view = render(field(sourceB));
  expect(screen.getByRole('combobox')).toHaveValue(sourceA);
  view.rerender(field(''));
  expect(screen.getByRole('combobox')).toHaveValue(sourceA);
  expect((window as any).appBuilderPageParams.readSource).toBe(sourceA);
});

it('resolves a confirmed-context reset through the actual BoundRender instead of retaining an old query row', () => {
  const w = window as any;
  w.appBuilderPageParams = {jobId: 'a'};
  useAppBuilderStore.getState().setPageQueries([{name: 'policy', kind: 'provider', providerId: 'synthetic.only', datasetId: '', sql: ''}]);
  const publish = (jobId: string, loading = false) => useAppBuilderStore.getState().setQueryState('policy', {
    data: [{jobId, task: ''}], isLoading: loading, error: null, lastRun: null
  });
  publish('a');
  const confirmed = "queries.policy && !queries.policy.error && queries.policy.data.length === 1 && queries.policy.data[0].jobId === params.jobId";
  const component = props('task', 'input', {stateName: 'task',
    resetKey: '{{ params.jobId }}',
    defaultValue: `{{ (${confirmed}) ? queries.policy.data[0].task : '' }}`}).component;
  render(<BoundRender module={InputModule} rprops={{component, editMode: false} as any}/>);
  fireEvent.change(screen.getByRole('textbox'), {target: {value: 'dirty a'}});
  act(() => publish('a', true));
  expect(screen.getByRole('textbox')).toHaveValue('dirty a');
  act(() => {
    w.appBuilderPageParams = {jobId: 'b'};
    publish('a', true);
    document.dispatchEvent(new CustomEvent('page-param-changed'));
  });
  expect(screen.getByRole('textbox')).toHaveValue('');
  expect(w.appBuilderActionInputs.task).toBe('');
  act(() => publish('b'));
  expect(screen.getByRole('textbox')).toHaveValue('');
  expect(w.appBuilderActionInputs.task).toBe('');
});

it.each([['input', InputProperties], ['select', SelectProperties], ['checkbox', CheckboxProperties]] as const)(
  'exposes the reset key as an editable Builder binding for %s', (type, Properties) => {
    const update = vi.fn();
    const component = props('field', type, {resetKey: '{{ params.jobId }}'}).component;
    render(<Properties component={component} containerId="container" onUpdateComponent={update}/>);
    const input = screen.getByLabelText('Reset key (binding)');
    expect(input).toHaveValue('{{ params.jobId }}');
    expect(document.getElementById(input.getAttribute('aria-describedby')!)).toHaveTextContent('restore the current default');
    fireEvent.change(input, {target: {value: '{{ params.contextId }}'}});
    expect(update).toHaveBeenCalledWith('field', 'container', {properties: {resetKey: '{{ params.contextId }}'}});
  });
