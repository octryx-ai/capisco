import React from 'react';
import { render } from '@testing-library/react';
import { ColumnsContainer } from '../../components/canvas/ColumnsContainer';

/**
 * Pages built with the columns layout (page generators, MCP, AI agents) must look exactly as before the
 * free grid arrived: the view of such a section is pinned here as recorded before the change (snapshot). Edit-mode
 * changes (the conditional slot, "convert to free grid") do not reach the view.
 */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => String(o?.defaultValue || k).replace(/\{\{(\w+)\}\}/g, (_: string, x: string) => String(o?.[x] ?? '')) })
}));
vi.mock('../../modules/registry', () => ({
  getComponentModule: (type: string) => ({
    label: type,
    render: ({ component }: any) => <div data-render={component.id}>{component.properties?.label || component.id}</div>
  })
}));
vi.mock('../../components/canvas/BoundRender', () => ({ BoundRender: ({ module, rprops }: any) => module.render(rprops) }));

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => vi.unstubAllGlobals());

const props: any = {
  onContainerClick: () => {},
  onComponentSelect: () => {},
  onComponentSettingsClick: () => {},
  selectedComponentIds: [],
  selectedComponentId: null
};

/** A monitoring page as a page generator writes it: rows of key figures, a figure and its message on one cell. */
const rows = {
  id: 'kpis',
  type: 'container',
  layout: '',
  layoutType: 'columns',
  columnCount: 12,
  columnGap: 16,
  minColumnWidth: 58,
  columnFlow: 'rows',
  components: [
    { id: 'requests', type: 'bignumber', column: 0, columnSpan: 3, columnRow: 0, properties: { label: 'Requests', visibleWhen: 'false' } },
    { id: 'requests-empty', type: 'stat', column: 0, columnSpan: 3, columnRow: 0, properties: { label: 'No requests', visibleWhen: 'true' } },
    { id: 'latency', type: 'bignumber', column: 3, columnSpan: 3, columnRow: 0, properties: { label: 'Latency' } },
    { id: 'chart', type: 'chart', column: 0, columnSpan: 12, columnRow: 1, flowHeight: 300, properties: { label: 'Chart', chartHeight: '260' } }
  ]
} as any;

/** The default flow: stacks per column, a collapsible "Details" section in the row look. */
const stacks = {
  id: 'detail',
  type: 'container',
  layout: '',
  layoutType: 'columns',
  columnCount: 3,
  columnGap: 12,
  stackGap: 8,
  collapsible: true,
  disclosureTitle: 'More',
  appearance: 'card',
  components: [
    { id: 'a', type: 'text', column: 0, columnSpan: 1, properties: { label: 'A' } },
    { id: 'b', type: 'text', column: 0, columnSpan: 1, properties: { label: 'B' } },
    { id: 'c', type: 'keyvalue', column: 1, columnSpan: 2, flowHeight: 180, properties: { label: 'C' } }
  ]
} as any;

test('a columns section in rows (monitoring page) renders in the view exactly as before', () => {
  const r = render(<ColumnsContainer {...props} editMode={false} container={rows} />);
  expect(r.container.innerHTML).toMatchSnapshot();
});

test('a collapsible columns section of stacks renders in the view exactly as before', () => {
  const r = render(<ColumnsContainer {...props} editMode={false} container={stacks} />);
  expect(r.container.innerHTML).toMatchSnapshot();
});
