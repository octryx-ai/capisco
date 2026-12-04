/**
 * The graph tile must survive what a page does around it. Regression: a row action reran the page's queries
 * and the graph tile died with "TypeError: Cannot read properties of undefined (reading 'w')" thrown from
 * cytoscape's constructor while it ran the cose layout.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import { GraphComponent } from '../GraphComponent';
import { useAppBuilderStore } from '../../../store';

const cyto = vi.hoisted(() => ({ created: [] as any[], coseAlwaysFails: false }));
vi.mock('cytoscape', () => ({ default: (options: any) => {
  const instance: any = {
    options, destroyed: false, layouts: [] as string[],
    on: () => instance, resize: () => undefined, fit: () => undefined, zoom: () => 1, elements: () => [],
    batch: (fn: () => void) => fn(), nodes: () => [],
    destroy: () => { instance.destroyed = true; },
    layout: (layout: any) => ({ run: () => {
      instance.layouts.push(layout.name);
      const container = options.container as HTMLElement;
      if (layout.name === 'cose' && (cyto.coseAlwaysFails || !container.clientWidth || !container.clientHeight))
        throw new TypeError("Cannot read properties of undefined (reading 'w')");
    } }),
  };
  // Like cytoscape: the constructor runs options.layout (default 'grid').
  instance.layout({ name: 'grid', ...(options.layout || {}) }).run();
  cyto.created.push(instance);
  return instance;
} }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: any) => o?.defaultValue || key, i18n: { language: 'en' } }) }));

// Container size and ResizeObserver: jsdom has neither.
const size = { width: 600, height: 300 };
const observers: Array<() => void> = [];
class FakeResizeObserver { constructor(private callback: () => void) { observers.push(() => this.callback()); } observe() {} disconnect() {} }
const resized = () => act(() => { observers.slice().forEach(notify => notify()); });

const edges = [{ source: 'Asset A', target: 'Item 1' }, { source: 'Asset A', target: 'Item 2' }];
const graphTile = { id: 'asset-graph', type: 'graph', content: 'Relations', properties: { queryName: 'graph', layout: 'cose' } } as any;
const setGraph = (state: { data: any[]; isLoading: boolean }) =>
  act(() => useAppBuilderStore.getState().setQueryState('graph', { ...state, error: null, lastRun: state.isLoading ? null : new Date().toISOString() } as any));

beforeEach(() => {
  cyto.created.length = 0; cyto.coseAlwaysFails = false; observers.length = 0;
  size.width = 600; size.height = 300;
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => size.width });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => size.height });
  act(() => useAppBuilderStore.getState().setPageQueries([{ name: 'graph', datasetId: 7, sql: "SELECT source, target FROM edges" }] as any));
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
  vi.unstubAllGlobals();
  delete (HTMLElement.prototype as any).clientWidth;
  delete (HTMLElement.prototype as any).clientHeight;
});

it('a layout that throws falls back to the grid layout instead of taking the tile down', () => {
  cyto.coseAlwaysFails = true;
  setGraph({ data: edges, isLoading: false });
  render(<GraphComponent component={graphTile} editMode={false} />);

  expect(cyto.created).toHaveLength(1);
  // Constructor without a layout of consequence, then cose (throws), then grid.
  expect(cyto.created[0].layouts).toEqual(['preset', 'cose', 'grid']);
  expect(screen.getByText('Relations')).toBeTruthy();
  expect(screen.queryByText('This tile could not be drawn')).toBeNull();
});

it('waits for a container with a size before it builds (no build into a zero-size box)', () => {
  size.width = 0; size.height = 0;
  setGraph({ data: edges, isLoading: false });
  render(<GraphComponent component={graphTile} editMode={false} />);
  expect(cyto.created).toHaveLength(0);

  size.width = 480; size.height = 260;
  resized();
  expect(cyto.created).toHaveLength(1);
  expect(cyto.created[0].layouts).toEqual(['preset', 'cose']);
  expect(cyto.created[0].destroyed).toBe(false);
});

it('keeps its drawing while the query reruns, shows empty data as empty, and draws again when data returns', () => {
  setGraph({ data: edges, isLoading: false });
  render(<GraphComponent component={graphTile} editMode={false} />);
  expect(cyto.created).toHaveLength(1);

  // Rerun in flight - a context-bound query even restarts with no rows.
  setGraph({ data: [], isLoading: true });
  expect(cyto.created).toHaveLength(1);
  expect(cyto.created[0].destroyed).toBe(false);

  // The answer is empty: nothing to draw, nothing is built.
  setGraph({ data: [], isLoading: false });
  expect(cyto.created).toHaveLength(1);
  expect(cyto.created[0].destroyed).toBe(true);
  expect(screen.getByText('No relations in the data')).toBeTruthy();

  // Data again: one fresh drawing.
  setGraph({ data: [], isLoading: true });
  setGraph({ data: edges, isLoading: false });
  expect(cyto.created).toHaveLength(2);
  expect(cyto.created[1].destroyed).toBe(false);
  expect(cyto.created[1].options.elements.filter((e: any) => !e.data.source)).toHaveLength(3);
});
