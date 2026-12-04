import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { PlacementField } from '..';
import { placementSummary } from '../placement/placementSummary';
import type { Container, ContainerComponent } from '../../../types';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any = {}) =>
  String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? '')) }) }));

const t = ((key: string, options: any = {}) =>
  String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? ''))) as any;
const widget = (patch: Partial<ContainerComponent> = {}): ContainerComponent => ({ id: 'w', type: 'text', properties: { keep: 'me' }, ...patch });
const parent = (component: ContainerComponent, patch: Partial<Container> = {}): Container =>
  ({ id: 'p', type: 'container', layout: 'full', layoutType: 'columns', columnCount: 12, components: [component], ...patch });

it('shows the span on a mini grid of the parent columns; clicking a cell writes what the start-column select writes', () => {
  const component = widget({ column: 2, columnSpan: 4 });
  const update = vi.fn();
  const { container } = render(<PlacementField component={component} parent={parent(component)} update={update} onUpdateContainer={vi.fn()} />);
  const cells = container.querySelectorAll('.apb-prop-minigrid__cell');
  expect(cells).toHaveLength(12);
  expect(Array.from(cells).map(cell => cell.classList.contains('is-on'))).toEqual(
    [false, false, true, true, true, true, false, false, false, false, false, false]);

  fireEvent.click(cells[6]);
  const fromGrid = update.mock.lastCall![0];
  fireEvent.change(screen.getByLabelText('Start column'), { target: { value: '6' } });
  expect(update.mock.lastCall![0]).toEqual(fromGrid);
  expect(fromGrid).toEqual({ column: 6, columnSpan: 4 });
});

it('puts column, width, row and height in one row: short visible labels, the full names for assistive technology', () => {
  const component = widget({ columnRow: 1, columnRowSpan: 2 });
  render(<PlacementField component={component} parent={parent(component, { columnFlow: 'rows' })} update={vi.fn()} onUpdateContainer={vi.fn()} />);
  expect(screen.getByRole('group', { name: 'Position & size' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Start column' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Width in columns' })).toBeInTheDocument();
  expect(screen.getByRole('spinbutton', { name: 'Row' })).toHaveValue(2);
  expect(screen.getByRole('spinbutton', { name: 'Height in rows' })).toHaveValue(2);
  expect(screen.getByText('Column')).toBeVisible();
  expect(screen.getByText('Height')).toBeVisible();
});

it('summarises placement for the collapsed section header', () => {
  const component = widget({ column: 0, columnSpan: 6, flowHeight: 320 });
  expect(placementSummary(component, parent(component), t)).toBe('Columns 1–6 · 320 px');
  expect(placementSummary(component, parent(component, { layoutType: 'full-width' }), t)).toBe('Full width · 320 px');
  expect(placementSummary(widget({ properties: { autoWidth: false } }), parent(widget(), { layoutType: 'absolute-grid' }), t)).toBe('Fixed width');
  expect(placementSummary(component, undefined, t)).toBe('');
});
