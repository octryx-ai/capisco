import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { DataSourceSection } from '..';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any = {}) =>
  String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? '')) }) }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQueryNames: () => ['tickets', 'regions'] }));
afterEach(() => window.localStorage.clear());

const draw = (component: any, extra: any = {}) => {
  const onUpdateComponent = vi.fn();
  render(<DataSourceSection id="t.data" component={component} containerId="c" onUpdateComponent={onUpdateComponent}
    rowLimit selectionSource {...extra} />);
  return onUpdateComponent;
};

it('writes exactly the properties the hand-built panels wrote, keeping every other property', () => {
  const component = { id: 'w', type: 'sankey', properties: { sourceField: 'from' } };
  const update = draw(component);
  fireEvent.change(screen.getByLabelText('Page query (central, recommended)'), { target: { value: 'tickets' } });
  expect(update).toHaveBeenLastCalledWith('w', 'c', { properties: { sourceField: 'from', queryName: 'tickets' } });
  fireEvent.change(screen.getByLabelText('Dataset'), { target: { value: '3' } });
  expect(update).toHaveBeenLastCalledWith('w', 'c', { dataset: '3' });
  fireEvent.change(screen.getByLabelText('SQL query (with ${param.x}/${field} placeholders)'), { target: { value: 'SELECT 1' } });
  expect(update.mock.lastCall![2]).toEqual({ properties: { sourceField: 'from', query: 'SELECT 1' } });
  fireEvent.change(screen.getByLabelText('Row limit'), { target: { value: '500' } });
  expect(update.mock.lastCall![2].properties.dataLimit).toBe('500');
  fireEvent.change(screen.getByLabelText('Selection source (optional)'), { target: { value: 'sel' } });
  expect(update.mock.lastCall![2].properties.listenTo).toBe('sel');
});

it('starts open while nothing is configured and summarises the source once collapsed', () => {
  draw({ id: 'a', type: 'x', properties: {} });
  expect(screen.getByRole('button', { name: 'Data source' })).toHaveAttribute('aria-expanded', 'true');
});

it('summarises a configured source and can hide the own query behind a chosen page query', () => {
  draw({ id: 'b', type: 'x', dataset: '7', properties: { queryName: 'regions', dataLimit: '200' } }, { ownQueryOnlyWithoutPageQuery: true });
  const header = screen.getByRole('button', { name: 'Data source' });
  expect(header).toHaveAttribute('aria-expanded', 'false');
  expect(header).toHaveAccessibleDescription('Page query: regions · 200 rows');
  expect(screen.queryByLabelText('Dataset')).toBeNull();
});
