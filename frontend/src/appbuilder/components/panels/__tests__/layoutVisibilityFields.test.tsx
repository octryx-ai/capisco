import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ComponentOrganisation, ComponentPlacement, ComponentVisibility, SELECTION_VISIBLE_WHEN } from '../LayoutVisibilityFields';
import { evaluateBindingExpression } from '../../../utils/binding';
import type { Container, ContainerComponent } from '../../../types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options: any = {}) => String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? ''))
  })
}));
vi.mock('../../../store', () => ({ useAppBuilderStore: { getState: () => ({}) } }));

const widget = (patch: Partial<ContainerComponent> = {}): ContainerComponent => ({
  id: 'selected',
  type: 'filterbar',
  properties: { filters: 'unchanged', visibleRoles: 'EDITOR' },
  ...patch
});
const parent = (component: ContainerComponent, patch: Partial<Container> = {}): Container => ({
  id: 'parent',
  type: 'container',
  layout: 'full',
  layoutType: 'columns',
  columnCount: 5,
  components: [component],
  ...patch
});
const place = (component: ContainerComponent, container: Container) => {
  const update = vi.fn(),
    onUpdateContainer = vi.fn();
  const result = render(<ComponentPlacement component={component} parent={container} update={update} onUpdateContainer={onUpdateContainer} />);
  return { ...result, update, onUpdateContainer };
};

it('FullWidth offers effective content sizing without ignored column or auto-width controls', () => {
  const component = widget({ column: 2, columnSpan: 4, columnRow: 8, gridHeight: 300, properties: { autoWidth: false } });
  const { update, onUpdateContainer } = place(component, parent(component, { layoutType: 'full-width' }));
  expect(screen.getByText('Full container width. Configure the height below or drag the bottom-right handle.')).toBeVisible();
  expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Component height')).toHaveValue('auto');
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(update).not.toHaveBeenCalled();
  expect(onUpdateContainer).not.toHaveBeenCalled();
});

it.each(['columns', 'full-width'])('can set bounded content height then restore automatic sizing in %s', layoutType => {
  const original = widget({ minHeight: 100, maxHeight: 500 });
  const changes = vi.fn();
  function Harness() {
    const [component, setComponent] = useState(original);
    return (
      <ComponentPlacement
        component={component}
        parent={parent(component, { layoutType })}
        update={patch => {
          changes(patch);
          setComponent(current => ({ ...current, ...patch }));
        }}
        onUpdateContainer={vi.fn()}
      />
    );
  }
  render(<Harness />);
  fireEvent.change(screen.getByLabelText('Component height'), { target: { value: 'fixed' } });
  expect(screen.getByLabelText('Content height (px)')).toHaveValue(320);
  fireEvent.change(screen.getByLabelText('Content height (px)'), { target: { value: '9999' } });
  expect(screen.getByLabelText('Content height (px)')).toHaveValue(500);
  fireEvent.change(screen.getByLabelText('Component height'), { target: { value: 'auto' } });
  expect(screen.queryByLabelText('Content height (px)')).toBeNull();
  expect(changes.mock.lastCall![0]).toMatchObject({ flowHeight: undefined });
  expect(original.properties).toEqual({ filters: 'unchanged', visibleRoles: 'EDITOR' });
});

it('stacks offer configured column bounds, clamp span atomically when moved, and hide irrelevant row controls', () => {
  const component = widget({ column: 1, columnSpan: 3 });
  const { update } = place(component, parent(component, { columnFlow: 'stacks' }));
  const start = screen.getByLabelText('Start column'),
    span = screen.getByLabelText('Width in columns');
  expect(start.querySelectorAll('option')).toHaveLength(5);
  expect(span.querySelectorAll('option')).toHaveLength(4);
  fireEvent.change(start, { target: { value: '4' } });
  expect(update).toHaveBeenLastCalledWith({ column: 4, columnSpan: 1 });
  expect(screen.queryByLabelText('Row')).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
});

it('implicit column/row positions match the current canvas by component ID, even with a cloned selection object', () => {
  const selected = widget();
  const actual = { ...selected };
  place(selected, parent(actual, { columnFlow: 'rows', components: [widget({ id: 'other' }), actual] }));
  expect(screen.getByLabelText('Start column')).toHaveValue('1');
  expect(screen.getByLabelText('Row')).toHaveValue(2);
});

it('row layout offers bounded effective row and row-span edits without inventing new persistence fields', () => {
  const component = widget({ columnRow: 2, columnRowSpan: 2 });
  const { update } = place(component, parent(component, { columnFlow: 'rows' }));
  fireEvent.change(screen.getByLabelText('Row'), { target: { value: '999' } });
  expect(update).toHaveBeenLastCalledWith({ columnRow: 100 });
  fireEvent.change(screen.getByLabelText('Height in rows'), { target: { value: '-10' } });
  expect(update).toHaveBeenLastCalledWith({ columnRowSpan: 1 });
  fireEvent.change(screen.getByLabelText('Row'), { target: { value: '' } });
  expect(update).toHaveBeenCalledTimes(2);
});

it('region assignment edits the selected tile and shared resizing updates both areas in one operation', () => {
  const main = widget({ column: 0, columnSpan: 3 });
  const context = widget({ id: 'context', column: 3, columnSpan: 2, properties: { visibleWhen: '{{selection.id}}', queryName: 'context' } });
  const container = parent(main, { columnFlow: 'regions', contextColumn: 3, components: [main, context] });
  const { update, onUpdateContainer } = place(main, container);
  expect(screen.queryByLabelText('Width in columns')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Row')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Area'), { target: { value: 'context' } });
  expect(update).toHaveBeenLastCalledWith({ column: 3, columnSpan: 2 });
  const slider = screen.getByRole('slider');
  expect(slider).toHaveAttribute('max', '4');
  fireEvent.pointerDown(slider);
  fireEvent.change(slider, { target: { value: '4' } });
  fireEvent.change(slider, { target: { value: '1' } });
  fireEvent.change(slider, { target: { value: '2' } });
  expect(slider).toHaveValue('2');
  expect(screen.getByText('Main 40% · Context 60%')).toBeVisible();
  expect(onUpdateContainer).not.toHaveBeenCalled();
  fireEvent.pointerUp(slider);
  fireEvent.blur(slider);
  expect(onUpdateContainer).toHaveBeenCalledOnce();
  const [id, change] = onUpdateContainer.mock.calls[0];
  expect(id).toBe(container.id);
  expect(change.contextColumn).toBe(2);
  expect(change.components).toEqual([
    { ...main, columnSpan: 2 },
    { ...context, column: 2, columnSpan: 3 }
  ]);
  expect(change.components[1].properties).toBe(context.properties);
  expect(container.components).toEqual([main, context]);
});

it('a repeated keyboard gesture commits once at key-up, and blur finishes a remaining preview once', () => {
  const component = widget();
  const { onUpdateContainer } = place(component, parent(component, { columnFlow: 'regions', contextColumn: 3 }));
  const slider = screen.getByRole('slider');
  fireEvent.keyDown(slider, { key: 'ArrowLeft' });
  fireEvent.change(slider, { target: { value: '2' } });
  fireEvent.keyDown(slider, { key: 'ArrowLeft', repeat: true });
  fireEvent.change(slider, { target: { value: '1' } });
  expect(onUpdateContainer).not.toHaveBeenCalled();
  fireEvent.keyUp(slider, { key: 'ArrowLeft' });
  fireEvent.blur(slider);
  expect(onUpdateContainer).toHaveBeenCalledOnce();
  expect(onUpdateContainer.mock.calls[0][1].contextColumn).toBe(1);
  fireEvent.change(slider, { target: { value: '4' } });
  fireEvent.blur(slider);
  expect(onUpdateContainer).toHaveBeenCalledTimes(2);
  expect(onUpdateContainer.mock.calls[1][1].contextColumn).toBe(4);
});

it('Escape and pointer cancellation discard every preview without adding history entries', () => {
  const component = widget();
  const { onUpdateContainer } = place(component, parent(component, { columnFlow: 'regions', contextColumn: 3 }));
  const slider = screen.getByRole('slider');
  fireEvent.pointerDown(slider);
  fireEvent.change(slider, { target: { value: '2' } });
  fireEvent.keyDown(slider, { key: 'Escape' });
  fireEvent.keyUp(slider, { key: 'Escape' });
  expect(slider).toHaveValue('3');
  fireEvent.pointerUp(slider);
  fireEvent.blur(slider);
  expect(onUpdateContainer).not.toHaveBeenCalled();
  fireEvent.pointerDown(slider);
  fireEvent.change(slider, { target: { value: '1' } });
  fireEvent.pointerCancel(slider);
  fireEvent.pointerUp(slider);
  fireEvent.blur(slider);
  expect(slider).toHaveValue('3');
  expect(onUpdateContainer).not.toHaveBeenCalled();
});

it('changing the selected component/container cancels the old gesture and never commits into the new container', () => {
  const component = widget(),
    update = vi.fn(),
    onUpdateContainer = vi.fn();
  const initial = parent(component, { columnFlow: 'regions', contextColumn: 3 });
  const { rerender } = render(<ComponentPlacement component={component} parent={initial} update={update} onUpdateContainer={onUpdateContainer} />);
  const slider = screen.getByRole('slider');
  fireEvent.pointerDown(slider);
  fireEvent.change(slider, { target: { value: '1' } });
  const nextComponent = widget({ id: 'another' });
  rerender(
    <ComponentPlacement
      component={nextComponent}
      parent={{ ...initial, id: 'another-container', components: [nextComponent] }}
      update={update}
      onUpdateContainer={onUpdateContainer}
    />
  );
  expect(screen.getByRole('slider')).toHaveValue('3');
  fireEvent.pointerUp(screen.getByRole('slider'));
  fireEvent.blur(screen.getByRole('slider'));
  expect(onUpdateContainer).not.toHaveBeenCalled();
});

it('absolute layouts retain auto-width and all unrelated properties', () => {
  const component = widget();
  const { update } = place(component, parent(component, { layoutType: 'absolute-grid' }));
  fireEvent.click(screen.getByRole('checkbox'));
  expect(update).toHaveBeenCalledWith({ properties: { ...component.properties, autoWidth: false } });
  expect(screen.queryByLabelText('Start column')).not.toBeInTheDocument();
});

it('visibility presets use the existing binding contract and preserve role/group/widget properties', () => {
  const changes = vi.fn();
  const original = widget();
  function Harness() {
    const [component, setComponent] = useState(original);
    return (
      <ComponentVisibility
        component={component}
        update={change => {
          changes(change);
          setComponent(current => ({ ...current, ...change }));
        }}
      />
    );
  }
  render(<Harness />);
  fireEvent.change(screen.getByLabelText('Show widget'), { target: { value: 'selection' } });
  expect(changes).toHaveBeenLastCalledWith({ properties: { ...original.properties, visibleWhen: SELECTION_VISIBLE_WHEN } });
  const ctx: any = { selection: null, queries: {}, params: {}, user: null, vars: {} };
  const expression = SELECTION_VISIBLE_WHEN.slice(2, -2);
  for (const value of [null, {}, { ticket_id: 1 }]) {
    ctx.selection = value;
    expect(Boolean(evaluateBindingExpression(expression, ctx).value)).toBe(value !== null && Object.keys(value).length > 0);
  }
  fireEvent.change(screen.getByLabelText('Show widget'), { target: { value: 'always' } });
  expect(changes).toHaveBeenLastCalledWith({ properties: { ...original.properties, visibleWhen: undefined } });
});

it('advanced visibility uses the real BindingInput and preserves an arbitrary condition without implicit rewrites', () => {
  const original = widget({ properties: { queryName: 'orders', visibleWhen: '{{params.ticketId}}' } });
  const changes = vi.fn();
  function Harness() {
    const [component, setComponent] = useState(original);
    return (
      <ComponentVisibility
        component={component}
        update={change => {
          changes(change);
          setComponent(current => ({ ...current, ...change }));
        }}
      />
    );
  }
  render(<Harness />);
  expect(screen.getByLabelText('Visibility condition')).toHaveValue('{{params.ticketId}}');
  expect(changes).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Visibility condition'), { target: { value: '{{selection.amount > 10}}' } });
  expect(changes).toHaveBeenLastCalledWith({ properties: { queryName: 'orders', visibleWhen: '{{selection.amount > 10}}' } });
  fireEvent.change(screen.getByLabelText('Visibility condition'), { target: { value: '' } });
  expect(screen.getByLabelText('Visibility condition')).toHaveValue('');
});

it('choosing Advanced from Always opens the binding editor without changing persisted properties', () => {
  const update = vi.fn();
  render(<ComponentVisibility component={widget()} update={update} />);
  fireEvent.change(screen.getByLabelText('Show widget'), { target: { value: 'advanced' } });
  expect(screen.getByLabelText('Visibility condition')).toHaveValue('');
  expect(update).not.toHaveBeenCalled();
});

it('organisation fields have separate labels and preserve unknown existing disclosure icons', () => {
  const component = widget({
    properties: {
      sectionTab: 'history',
      disclosureGroup: 'details',
      collapsible: true,
      disclosureTitle: 'Saved title',
      disclosureIcon: 'custom',
      queryName: 'keep'
    }
  });
  const update = vi.fn();
  render(<ComponentOrganisation component={component} update={update} />);
  fireEvent.click(screen.getByText('Sections & detail groups'));
  expect(screen.getByLabelText('Section ID (empty: always visible)')).toHaveValue('history');
  expect(screen.getByLabelText('Detail group icon')).toHaveValue('custom');
  fireEvent.change(screen.getByLabelText('Detail group title'), { target: { value: 'Updated' } });
  expect(update).toHaveBeenLastCalledWith({ properties: { ...component.properties, disclosureTitle: 'Updated' } });
});
