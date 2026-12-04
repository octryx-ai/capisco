import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useAppBuilderStore } from '../../../store';
import { setPageParam } from '../../../utils/pageParams';
import { BoundRender } from '../../../components/canvas/BoundRender';
import { ButtonComponent } from '../../button/ButtonComponent';
import { ParameterFormComponent } from '../ParameterFormComponent';
const execute = vi.hoisted(() => vi.fn());
vi.mock('../../../utils/pageActions', async original => ({ ...((await original()) as any), executePageAction: execute }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), user: { username: 'fixture' } }) }));
vi.mock('../../../../context/ConfirmContext', () => ({ useConfirm: () => vi.fn() }));
vi.mock('../../../hooks/useEventManager', () => ({ useFireEvent: () => vi.fn() }));
vi.mock('../../../../services/WorkflowService', () => ({ default: class {} }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
});
it('keeps the real bound ServerAction button disabled until valid and revokes it synchronously with job context', () => {
  (window as any).appBuilderPageParams = {};
  (window as any).appBuilderActionInputs = {};
  window.history.replaceState(null, '', '/');
  const job = {
    jobId: 'A',
    revision: 1,
    enabled: true,
    canRun: true,
    parameterSchema: JSON.stringify([{ name: 'scope', label: 'Scope', type: 'enum', required: true, options: ['quick'], defaultValue: '' }])
  };
  act(() => {
    useAppBuilderStore.getState().setPageQueries([{ name: 'jobs', kind: 'provider', providerId: 'jobs.list', params: {} }] as any);
    useAppBuilderStore.getState().setQueryState('jobs', { data: [job], isLoading: false, error: null } as any);
    setPageParam('jobId', 'A');
  });
  const component = {
    id: 'params',
    type: 'parameterform',
    properties: { stateName: 'jobParams', queryName: 'jobs', enabledField: 'enabled', canRunField: 'canRun' }
  } as any;
  const button = {
    id: 'start',
    type: 'button',
    content: 'Start',
    properties: {
      serverAction: 'jobs.start',
      enabledWhen: '{{ vars.jobParamsValid === true }}',
      serverActionParams: '{"jobId":"${param.jobId}","params":"${input.jobParams}"}'
    }
  } as any;
  render(
    <>
      <ParameterFormComponent component={component} editMode={false} />
      <BoundRender module={{ render: (props: any) => <ButtonComponent {...props} /> } as any} rprops={{ component: button, editMode: false }} />
    </>
  );
  const control = screen.getByRole('button', { name: 'Start' }) as HTMLButtonElement;
  expect(control.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Scope *'), { target: { value: 'quick' } });
  expect(control.disabled).toBe(false);
  act(() => setPageParam('jobId', 'B'));
  expect(control.disabled).toBe(true);
  expect((window as any).appBuilderActionInputs.jobParams).toBe('');
  fireEvent.click(control);
  expect(execute).not.toHaveBeenCalled();
});
