import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SelectComponent } from '../SelectComponent';
import { useAppBuilderStore } from '../../../store';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: any) => o?.defaultValue || key }) }));
const options = [
  { value: 'ASSIGN', label: 'Assign', icon: 'user' },
  { value: 'TRANSITION', label: 'Change status', icon: 'check' }
];
const component = (patch: any = {}) =>
  ({
    id: 'workAction',
    type: 'select',
    content: '',
    properties: { label: 'Ticket actions', stateName: 'action', displayMode: 'buttons', options: JSON.stringify(options), resetKey: 'ticket-A:0', ...patch }
  }) as any;
beforeEach(() => {
  useAppBuilderStore.getState().resetPageQueries();
  (window as any).appBuilderActionInputs = {};
  (window as any).appBuilderInputs = {};
});
afterEach(() => {
  cleanup();
  useAppBuilderStore.getState().resetPageQueries();
  vi.unstubAllGlobals();
});
it('selects only an input value without a workflow request and clears it on revision or revoked choices', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const view = render(<SelectComponent component={component()} editMode={false} />);
  expect(screen.getByRole('group', { name: 'Ticket actions' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
  expect((window as any).appBuilderActionInputs.action).toBe('ASSIGN');
  expect(screen.getByRole('button', { name: 'Assign' })).toHaveAttribute('aria-pressed', 'true');
  view.rerender(<SelectComponent component={component({ resetKey: 'ticket-A:1' })} editMode={false} />);
  expect((window as any).appBuilderActionInputs.action).toBe('');
  fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
  view.rerender(<SelectComponent component={component({ resetKey: 'ticket-A:1', options: JSON.stringify([options[1]]) })} editMode={false} />);
  expect((window as any).appBuilderActionInputs.action).toBe('');
  expect(fetch).not.toHaveBeenCalled();
});
it('can close an optional action and does not present stale query choices as usable while loading or failing', () => {
  const query = () => act(() => useAppBuilderStore.getState().setQueryState('choices', { data: options, isLoading: false, error: null, lastRun: null }));
  useAppBuilderStore.getState().setPageQueries([{ name: 'choices', datasetId: 1, sql: 'SELECT choices', runOnLoad: false }]);
  query();
  render(<SelectComponent component={component({ optionsQuery: 'choices' })} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
  fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
  expect((window as any).appBuilderActionInputs.action).toBe('');
  act(() => useAppBuilderStore.getState().setQueryState('choices', { data: options, isLoading: true, error: null, lastRun: null }));
  expect(screen.getByRole('button', { name: 'Assign' })).toBeDisabled();
  act(() => useAppBuilderStore.getState().setQueryState('choices', { data: options, isLoading: false, error: 'denied', lastRun: null }));
  expect(screen.getByRole('button', { name: 'Assign' })).toBeDisabled();
});
it('overflow menu: buttons beyond maxVisible go into "More"; choosing there selects and the choice moves onto the line; keyboard reaches it', () => {
  const many = [...options, { value: 'NOTE', label: 'Add note', icon: 'file' }, { value: 'CLAIM', label: 'Take over' }];
  render(
    <SelectComponent
      component={component({ options: JSON.stringify(many), overflow: 'menu', maxVisible: 2, buttonSize: 'compact', labelPosition: 'inline' })}
      editMode={false}
    />
  );
  expect(document.querySelector('.apb-select-buttons--compact.apb-select-buttons--line')).not.toBeNull();
  expect(document.querySelector('.apb-select--label-inline')).not.toBeNull();
  const group = screen.getByRole('group', { name: 'Ticket actions' });
  const onLine = () => Array.from(group.querySelectorAll(':scope > button')).map(b => b.textContent);
  expect(onLine()).toEqual(['Assign', 'Change status']);
  const more = screen.getByRole('button', { name: /More/ });
  fireEvent.keyDown(more, { key: 'ArrowDown' });
  const items = screen.getAllByRole('menuitemradio');
  expect(items.map(i => i.textContent)).toEqual(['Add note', 'Take over']);
  expect(document.activeElement).toBe(items[0]);
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
  expect(document.activeElement).toBe(screen.getAllByRole('menuitemradio')[1]);
  fireEvent.click(screen.getAllByRole('menuitemradio')[1]);
  expect((window as any).appBuilderActionInputs.action).toBe('CLAIM');
  expect(screen.queryByRole('menu')).toBeNull();
  // the selection stays visible on the line
  expect(onLine()).toEqual(['Assign', 'Take over']);
  expect(screen.getByRole('button', { name: 'Take over' })).toHaveAttribute('aria-pressed', 'true');
});
it('a hidden label still names the group for screen readers', () => {
  render(<SelectComponent component={component({ labelPosition: 'hidden' })} editMode={false} />);
  expect(screen.queryByText('Ticket actions')).toBeNull();
  expect(screen.getByRole('group', { name: 'Ticket actions' })).toBeVisible();
});
