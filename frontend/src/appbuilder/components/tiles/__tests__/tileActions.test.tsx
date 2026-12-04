import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useAppBuilderStore } from '../../../store';
import { TileActionsHost } from '../TileActionsHost';
import { TileMenu } from '../TileMenu';
import { TILE_ACTION, TileChromeContext, requestAddTile, requestTileAction, tileMenuActions } from '../tileEvents';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: any) => String(o?.defaultValue || k).replace(/\{\{(\w+)\}\}/g, (_: string, x: string) => String(o?.[x] ?? '')),
    i18n: { language: 'en' }
  })
}));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), user: { username: 'alice' } }) }));
vi.mock('../../chartbuilder/RowsGrid', () => ({ RowsGrid: ({ rows }: any) => <div data-testid="rows">{rows.length}</div> }));
vi.mock('../../../modules/registry', () => ({ getComponentModule: (type: string) => ({ label: type, render: () => null }) }));
vi.mock('../../canvas/BoundRender', () => ({ BoundRender: ({ rprops }: any) => <div data-testid="large">{rprops.component.properties?.chartHeight}</div> }));
/** The widget editor itself is tested on its own (widgeteditor/__tests__); here it applies a fixed result. */
vi.mock('../../widgeteditor/WidgetEditorDialog', () => ({
  default: (p: any) => (
    <div role="dialog">
      <span>{p.isNew ? 'editor: new tile' : `editor: ${p.component.id}`}</span>
      <button
        type="button"
        onClick={() => {
          p.onUpdateComponent(p.component.id, p.containerId, {
            type: 'bignumber',
            content: 'Cancellations',
            properties: { queryName: 'cancellations', valueField: 'value' }
          });
          p.onClose();
        }}
      >
        apply
      </button>
    </div>
  )
}));

const kpis = () =>
  ({
    id: 'kpis',
    type: 'container',
    layout: '',
    layoutType: 'columns',
    columnCount: 12,
    columnGap: 16,
    columnFlow: 'rows',
    components: [
      { id: 'requests', type: 'bignumber', content: '', column: 0, columnSpan: 3, columnRow: 0, properties: { queryName: 'requests', valueField: 'value' } },
      { id: 'latency', type: 'bignumber', content: '', column: 3, columnSpan: 3, columnRow: 0, properties: { queryName: 'latency', valueField: 'value' } },
      { id: 'intro', type: 'text', content: 'About this page', column: 0, columnSpan: 12, columnRow: 1, properties: {} }
    ]
  }) as any;

const store = () => useAppBuilderStore.getState();
const tiles = () => store().containers.flatMap(c => c.components);
const tileOf = (id: string) => tiles().find(c => c.id === id)!;

beforeEach(() => {
  act(() => {
    store().setContainers([kpis()], { pushToHistory: false, syncSelection: true });
    store().clearHistory();
    store().setMode('edit');
  });
});
afterEach(() => {
  cleanup();
  act(() => {
    store().setContainers([], { pushToHistory: false, syncSelection: true });
    store().setMode('edit');
  });
});

describe('Add tile', () => {
  test('opens the tile editor for a new tile; applying places it where "+" was clicked and the layout stays valid JSON', async () => {
    render(<TileActionsHost pageId="262" />);
    act(() => requestAddTile({ containerId: 'kpis', afterId: 'latency' }));
    expect(await screen.findByText('editor: new tile')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'apply' }));
    const added = tiles().find(c => !['requests', 'latency', 'intro'].includes(c.id))!;
    // beside "latency" in its row, in layout order right after it
    expect(added).toMatchObject({
      type: 'bignumber',
      content: 'Cancellations',
      column: 6,
      columnSpan: 3,
      columnRow: 0,
      properties: { queryName: 'cancellations', valueField: 'value' }
    });
    expect(store().containers[0].components.map(c => c.id)).toEqual(['requests', 'latency', added.id, 'intro']);
    // what would be saved: the same document shape, only the new tile more
    const saved = JSON.parse(store().buildLayoutJson());
    expect(saved.containers[0].components).toHaveLength(4);
    expect(Object.keys(saved.containers[0])).toEqual(Object.keys(kpis()));
    expect(Object.keys(saved.containers[0].components[2]).sort()).toEqual(['column', 'columnRow', 'columnSpan', 'content', 'id', 'properties', 'type']);
    // selected, and Ctrl+Z takes it away again
    expect(store().selectedComponents).toEqual([{ containerId: 'kpis', componentId: added.id }]);
    act(() => store().undo());
    expect(tiles().map(c => c.id)).toEqual(['requests', 'latency', 'intro']);
  });

  test('on an empty page the first tile gets its own section on the free grid', async () => {
    act(() => store().setContainers([], { pushToHistory: false, syncSelection: true }));
    render(<TileActionsHost />);
    act(() => requestAddTile());
    fireEvent.click(await screen.findByRole('button', { name: 'apply' }));
    expect(store().containers).toHaveLength(1);
    expect(store().containers[0]).toMatchObject({ layoutType: 'absolute-grid', freeGrid: {}, autoCompact: 'vertical' });
    // a key figure: a quarter of the width (6 of 24 columns = 300 px of the 1200 px reference), at the start
    expect(store().containers[0].components[0]).toMatchObject({ type: 'bignumber', gridX: 0, gridY: 0, gridWidth: 300 });
  });

  test('cancelling adds nothing', async () => {
    render(<TileActionsHost />);
    act(() => requestAddTile({ containerId: 'kpis' }));
    await screen.findByText('editor: new tile');
    act(() => fireEvent.keyDown(document.body, { key: 'Escape' }));
    expect(tiles()).toHaveLength(3);
  });
});

describe('tile menu actions', () => {
  test('duplicate: a copy right after the original, selected', () => {
    render(<TileActionsHost />);
    act(() => requestTileAction('duplicate', 'latency', 'kpis'));
    const ids = store().containers[0].components.map(c => c.id);
    expect(ids).toHaveLength(4);
    const copy = tileOf(ids[2]);
    expect(copy).toMatchObject({ type: 'bignumber', properties: { queryName: 'latency', valueField: 'value' }, column: 6, columnSpan: 3, columnRow: 0 });
    expect(store().selectedComponents).toEqual([{ containerId: 'kpis', componentId: copy.id }]);
  });

  test('remove: gone at once, "Undo" puts it back where it was', () => {
    render(<TileActionsHost />);
    act(() => requestTileAction('remove', 'latency', 'kpis'));
    expect(tiles().map(c => c.id)).toEqual(['requests', 'intro']);
    const toast = screen.getByRole('status');
    expect(toast.textContent).toContain('Tile removed');
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    expect(store().containers[0]).toEqual(kpis());
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('edit: a data tile opens the tile editor, any other tile its properties - from view mode too', async () => {
    act(() => store().setMode('preview'));
    render(<TileActionsHost />);
    act(() => requestTileAction('edit', 'latency', 'kpis'));
    expect(store().mode).toBe('edit');
    expect(await screen.findByText('editor: latency')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'apply' }));
    expect(tileOf('latency')).toMatchObject({ content: 'Cancellations', properties: { queryName: 'cancellations' } });
    act(() => requestTileAction('edit', 'intro', 'kpis'));
    expect(store().activeSidebar).toBe('properties');
    expect(store().showRightPanel).toBe(true);
    expect(store().selectedComponents).toEqual([{ containerId: 'kpis', componentId: 'intro' }]);
  });

  test('keyboard on a focused tile: E edits, Delete removes', async () => {
    render(<TileActionsHost />);
    const tile = document.createElement('div');
    tile.className = 'apb-tile';
    tile.setAttribute('data-tile-edit', 'true');
    tile.setAttribute('data-component-id', 'requests');
    tile.tabIndex = 0;
    document.body.appendChild(tile);
    try {
      act(() => {
        fireEvent.keyDown(tile, { key: 'e' });
      });
      expect(await screen.findByText('editor: requests')).toBeTruthy();
      act(() => {
        fireEvent.keyDown(document.body, { key: 'Escape' });
      });
      act(() => {
        fireEvent.keyDown(tile, { key: 'Delete' });
      });
      expect(tiles().map(c => c.id)).toEqual(['latency', 'intro']);
    } finally {
      tile.remove();
    }
  });

  test("show data: the rows of the tile's query, with export; view large: the tile at window height", () => {
    act(() => {
      store().setPageQueries([{ name: 'latency', datasetId: 1, sql: 'SELECT 1' } as any]);
      useAppBuilderStore.setState(s => {
        s.queryStates = { ...(s.queryStates || {}), latency: { data: [{ value: 41 }, { value: 42 }], isLoading: false, error: null, lastRun: 'now' } };
      });
    });
    render(<TileActionsHost />);
    act(() => requestTileAction('data', 'latency', 'kpis'));
    expect(screen.getByTestId('rows').textContent).toBe('2');
    expect((screen.getByRole('button', { name: /CSV/ }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    act(() => requestTileAction('fullscreen', 'latency', 'kpis'));
    expect(screen.getByTestId('large')).toBeTruthy();
    act(() => {
      store().resetPageQueries();
    });
  });
});

describe('who sees what in the tile menu', () => {
  test('the entries follow the mode and the right to edit', () => {
    expect(tileMenuActions({ editMode: true, canEdit: true, readsData: true })).toEqual(['edit', 'duplicate', 'copyToPage', 'fullscreen', 'data', 'remove']);
    expect(tileMenuActions({ editMode: false, canEdit: true, readsData: true })).toEqual(['edit', 'fullscreen', 'data', 'copyToPage']);
    // may not edit (a tenant user, a reader): only looking
    expect(tileMenuActions({ editMode: false, canEdit: false, readsData: true })).toEqual(['fullscreen', 'data']);
    expect(tileMenuActions({ editMode: true, canEdit: false, readsData: false })).toEqual(['fullscreen']);
  });

  const openMenu = (canEdit: boolean, editMode: boolean) => {
    render(
      <TileChromeContext.Provider value={{ canEdit, menuInView: true }}>
        <TileMenu component={kpis().components[1]} containerId="kpis" editMode={editMode} />
      </TileChromeContext.Provider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tile menu' }));
    return screen.getByRole('menu');
  };

  test('a reader opens the menu and finds no editing entry', () => {
    const menu = openMenu(false, false);
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map(i => i.textContent)
    ).toEqual(['View large', 'Show data']);
  });

  test('an editor: the full menu by keyboard; an entry asks the builder to act', () => {
    const asked = vi.fn();
    document.addEventListener(TILE_ACTION, (e: Event) => asked((e as CustomEvent).detail));
    const menu = openMenu(true, true);
    const items = within(menu).getAllByRole('menuitem');
    expect(items.map(i => i.textContent)).toEqual(['EditE', 'Duplicate', 'Copy to another page …', 'View large', 'Show data', 'Remove']);
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(items[5]);
    fireEvent.click(items[1]);
    expect(asked).toHaveBeenCalledWith({ action: 'duplicate', componentId: 'latency', containerId: 'kpis' });
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
