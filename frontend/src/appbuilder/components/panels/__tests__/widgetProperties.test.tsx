import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { PropertiesPanel } from '../PropertiesPanel';
import { PropField, PropSection, PropTitleSlot } from '../../props';

const store = vi.hoisted(() => ({ containers: [] as any[] }));
const registry = vi.hoisted(() => ({ module: null as any }));
vi.mock('../../../store', () => ({ useAppBuilderStore: Object.assign((select: any) => select(store), { getState: () => store }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options: any = {}) =>
      key === 'di.regions' ? 'Regions' : String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? ''))
  })
}));
vi.mock('../../../modules/registry', () => ({ getComponentModule: () => registry.module }));
vi.mock('../EventEditor', () => ({ EventEditor: () => <p>event handlers</p> }));
vi.mock('../../common/RoleGroupMultiSelect', () => ({
  RoleGroupMultiSelect: ({ label }: any) => (
    <label>
      {label}
      <input />
    </label>
  )
}));
afterEach(() => {
  store.containers = [];
  window.localStorage.clear();
});

const component = { id: 'grid-1', type: 'aggrid', content: 'Open tickets', properties: {}, events: { onRowClick: [{ action: 'runWorkflow' }], onLoad: [] } };
const setup = () => {
  store.containers = [{ id: 'c', type: 'container', layout: 'full', layoutType: 'columns', columnCount: 4, components: [component] }];
  const onUpdateComponent = vi.fn();
  render(
    <PropertiesPanel
      selectedContainer={null}
      selectedComponent={{ component: component as any, containerId: 'c' }}
      selectedComponentsList={[]}
      layouts={[]}
      datasets={[]}
      dataSources={[]}
      onUpdateComponent={onUpdateComponent}
      onUpdateContainer={vi.fn()}
      onMinimize={vi.fn()}
    />
  );
  return { onUpdateComponent };
};

it('edits the title once, in the frame field presented the way the widget asks for', () => {
  registry.module = {
    label: 'AG Grid',
    contentField: { texts: (t: any) => ({ label: t('props.table.title', { defaultValue: 'Table title' }) }) },
    renderProperties: () => (
      <div>
        <label>
          Theme
          <select />
        </label>
      </div>
    )
  };
  const { onUpdateComponent } = setup();
  expect(screen.getAllByDisplayValue('Open tickets')).toHaveLength(1);
  fireEvent.change(screen.getByLabelText('Table title'), { target: { value: 'Closed tickets' } });
  expect(onUpdateComponent).toHaveBeenCalledWith('grid-1', 'c', { content: 'Closed tickets' });
  expect(screen.queryByText('Element type')).toBeNull();
});

it('orders every panel the same way: widget settings first, shared blocks collapsed at the end with summaries', () => {
  registry.module = {
    label: 'AG Grid',
    renderProperties: () => (
      <div>
        <label>
          Theme
          <select />
        </label>
      </div>
    )
  };
  setup();
  const titles = Array.from(document.querySelectorAll('.apb-props__body > [data-prop-section] > button .apb-prop-section__title')).map(
    title => title.textContent
  );
  expect(titles).toEqual(['Settings', 'Layout & visibility', 'Events']);
  expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('button', { name: 'Layout & visibility' })).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByRole('button', { name: 'Layout & visibility' })).toHaveAccessibleDescription('Column 1 · Always');
  expect(screen.getByRole('button', { name: 'Events' })).toHaveAccessibleDescription('1 bound');
});

it('a sectioned widget places the frame title itself and gets no extra "Settings" wrapper', () => {
  registry.module = {
    label: 'Heading',
    sectionedProperties: true,
    contentField: { texts: () => ({ label: 'Text' }) },
    renderProperties: () => (
      <PropSection id="x.content" title="Content" defaultOpen>
        <PropTitleSlot />
        <PropField label="Level">
          <select />
        </PropField>
      </PropSection>
    )
  };
  setup();
  expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
  expect(within(screen.getByRole('group', { name: 'Content' })).getByLabelText('Text')).toHaveValue('Open tickets');
});

it('search reaches the collapsed shared blocks and opens them', () => {
  registry.module = {
    label: 'AG Grid',
    renderProperties: () => (
      <div>
        <label>
          Theme
          <select />
        </label>
      </div>
    )
  };
  setup();
  expect(screen.getByLabelText('Stages')).not.toBeVisible();
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search settings…' }), { target: { value: 'stages' } });
  expect(screen.getByLabelText('Stages')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Layout & visibility' })).toHaveAttribute('aria-expanded', 'true');
  expect(screen.queryByRole('button', { name: 'Events' })).toBeNull();
  expect(screen.getByLabelText('Theme')).not.toBeVisible();
});

it('shows a "t:" title as the page shows it, and names the key under the field', () => {
  registry.module = { label: 'AG Grid', renderProperties: () => <div /> };
  Object.assign(component, { content: 't:di.regions' });
  try {
    setup();
    expect(screen.getByRole('heading', { name: 'Regions' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 't:di.regions' })).toBeNull();
    expect(screen.getByDisplayValue('t:di.regions')).toHaveAccessibleDescription(/^Key t:di\.regions/);
  } finally {
    Object.assign(component, { content: 'Open tickets' });
  }
});

it('offers the summary-line switch under the title only for widgets with an automatic summary, off by default', () => {
  const sectioned = (autoSummary?: boolean) => ({
    label: 'Heatmap',
    sectionedProperties: true,
    autoSummary,
    renderProperties: () => (
      <PropSection id="x.content" title="Content" defaultOpen>
        <PropTitleSlot />
      </PropSection>
    )
  });
  registry.module = sectioned(true);
  const { onUpdateComponent } = setup();
  const toggle = within(screen.getByRole('group', { name: 'Content' })).getByLabelText('Summary line under the title');
  expect(toggle).not.toBeChecked();
  fireEvent.click(toggle);
  expect(onUpdateComponent).toHaveBeenCalledWith('grid-1', 'c', { properties: { showSummary: true } });
});

it('shows no summary-line switch for widgets without an automatic summary', () => {
  registry.module = { label: 'Heading', sectionedProperties: true, renderProperties: () => <PropTitleSlot /> };
  setup();
  expect(screen.queryByLabelText('Summary line under the title')).toBeNull();
});
