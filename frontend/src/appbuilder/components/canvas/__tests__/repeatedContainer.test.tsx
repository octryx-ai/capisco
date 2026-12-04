import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useAppBuilderStore } from '../../../store';
import { RepeatedContainer } from '../RepeatedContainer';
import { useRowBinding } from '../../../utils/rowContext';
import { resolveRowBindings } from '../../../utils/binding';
import type { Container } from '../../../types';

/** Container.repeatQuery: one instance per row, {{row.x}} per instance, optional paging. */

const Probe = () => {
  const row = useRowBinding();
  return <div data-testid="instance">{String(row?.name ?? '')}</div>;
};
const container = (extra: Partial<Container> = {}): Container =>
  ({
    id: 'list',
    type: 'container',
    layout: 'full',
    layoutType: 'columns',
    components: [],
    repeatQuery: 'models',
    repeatKeyField: 'id',
    ...extra
  }) as Container;
const rows = Array.from({ length: 7 }, (_, i) => ({ id: 'm' + i, name: 'Model ' + i }));

beforeEach(() => {
  act(() => {
    useAppBuilderStore.getState().setPageQueries([{ name: 'models', kind: 'provider', providerId: 'reports.results', datasetId: '', sql: '', params: {} }]);
    useAppBuilderStore.getState().setQueryState('models', { data: rows, isLoading: false, error: null, lastRun: Date.now() } as any);
  });
});
afterEach(() => act(() => useAppBuilderStore.getState().resetPageQueries()));

describe('RepeatedContainer', () => {
  it('renders one instance per row, each with its own record', () => {
    render(<RepeatedContainer container={container()} editMode={false} render={() => <Probe />} />);
    expect(screen.getAllByTestId('instance').map(n => n.textContent)).toEqual(rows.map(r => r.name));
  });

  it('pages through the rows like the composite list', () => {
    render(<RepeatedContainer container={container({ repeatPageSize: 5 })} editMode={false} render={() => <Probe />} />);
    expect(screen.getAllByTestId('instance')).toHaveLength(5);
    expect(screen.getByText('1–5 / 7')).toBeTruthy();
    fireEvent.click(screen.getByText(/Next/));
    expect(screen.getAllByTestId('instance').map(n => n.textContent)).toEqual(['Model 5', 'Model 6']);
    expect(screen.getByText('6–7 / 7')).toBeTruthy();
  });

  it('shows the empty text and the editor template', () => {
    act(() => useAppBuilderStore.getState().setQueryState('models', { data: [], isLoading: false, error: null, lastRun: Date.now() } as any));
    const { unmount } = render(<RepeatedContainer container={container({ repeatEmptyText: 'No models' })} editMode={false} render={() => <Probe />} />);
    expect(screen.getByText('No models')).toBeTruthy();
    unmount();
    render(<RepeatedContainer container={container()} editMode render={() => <Probe />} />);
    expect(screen.getAllByTestId('instance')).toHaveLength(1);
  });

  it('fixes only row placeholders in event handlers', () => {
    const handlers = [{ actionType: 'navigate', config: { url: '/x', queryParams: { id: '{{row.id}}', who: '{{selection.id}}' } } }];
    expect(resolveRowBindings(handlers, { id: 'm3' })).toEqual([
      { actionType: 'navigate', config: { url: '/x', queryParams: { id: 'm3', who: '{{selection.id}}' } } }
    ]);
  });
});
