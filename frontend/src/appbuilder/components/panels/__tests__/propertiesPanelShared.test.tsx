import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { PropertiesPanel } from '../PropertiesPanel';

const store = vi.hoisted(() => ({ containers: [] as any[] }));
vi.mock('../../../store', () => ({ useAppBuilderStore: Object.assign((select: any) => select(store), { getState: () => store }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any = {}) =>
  String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? '')) }) }));
vi.mock('../../../modules/registry', () => ({ getComponentModule: () => ({ label: 'Filter bar',
  renderProperties: ({ containerId }: any) => <span data-testid="module-parent">{containerId}</span> }) }));
vi.mock('../EventEditor', () => ({ EventEditor: () => null }));
vi.mock('../../common/RoleGroupMultiSelect', () => ({ RoleGroupMultiSelect: () => null }));
afterEach(() => { store.containers = []; window.localStorage.clear(); });
// The shared blocks are collapsed at the end of the panel; open them like a user would.
const openLayout = () => fireEvent.click(screen.getByRole('button', { name: 'Layout & visibility' }));

const component = { id: 'widget', type: 'filterbar', content: 'Saved filters', properties: { filters: '[]' } };
const container = (layoutType = 'columns') => ({ id: 'actual-parent', type: 'container', layout: 'full', layoutType, columnCount: 5, components: [component] });
const setup = (containerId = 'actual-parent', selectedContainer: any = null) => {
  const onUpdateComponent = vi.fn(), onUpdateContainer = vi.fn();
  render(<PropertiesPanel selectedContainer={selectedContainer} selectedComponent={{ component, containerId }} selectedComponentsList={[]}
    layouts={[]} datasets={[]} dataSources={[]} onUpdateComponent={onUpdateComponent} onUpdateContainer={onUpdateContainer} onMinimize={vi.fn()} />);
  return { onUpdateComponent, onUpdateContainer };
};

it('uses the registered human widget label and properly associates the common title field', () => {
  store.containers = [container()];
  const { onUpdateComponent } = setup();
  // Header: the widget's title as its name, the human type label beside the id (no separate "Element type" row).
  expect(screen.getByRole('heading', { name: 'Saved filters' })).toBeVisible();
  expect(screen.getByText('Filter bar', { exact: true })).toBeVisible();
  expect(screen.getByText('widget', { exact: true })).toBeVisible();
  expect(screen.queryByText('FILTERBAR', { exact: true })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Title/Text'), { target: { value: 'Changed title' } });
  expect(onUpdateComponent).toHaveBeenCalledWith('widget', 'actual-parent', { content: 'Changed title' });
});

it('resolves the actual parent through component membership when selected container ID is unavailable', () => {
  store.containers = [container()];
  const { onUpdateComponent } = setup('missing-parent');
  expect(screen.getByTestId('module-parent')).toHaveTextContent('actual-parent');
  expect(screen.getByLabelText('Start column').querySelectorAll('option')).toHaveLength(5);
  fireEvent.change(screen.getByLabelText('Show widget'), { target: { value: 'selection' } });
  expect(onUpdateComponent.mock.calls[0].slice(0, 2)).toEqual(['widget', 'actual-parent']);
});

it('uses the component parent instead of an unrelated selected container for effective placement fields', () => {
  const unrelated = { ...container(), id: 'unrelated', layoutType: 'columns', columnCount: 12, components: [] };
  store.containers = [unrelated, container('full-width')];
  setup('unrelated', unrelated);
  openLayout();
  expect(screen.getByText('Full container width. Configure the height below or drag the bottom-right handle.')).toBeVisible();
  expect(screen.queryByLabelText('Start column')).not.toBeInTheDocument();
});

it('does not invent layout controls when the parent is unresolved', () => {
  setup('missing-parent');
  openLayout();
  expect(screen.getByRole('group', { name: 'Widget visibility' })).toBeVisible();
  expect(screen.queryByRole('group', { name: 'Position & size' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Show widget')).toBeVisible();
});
