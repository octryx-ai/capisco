import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FullWidthContainer } from '../FullWidthContainer';
import { ColumnsContainer } from '../ColumnsContainer';
import {
  beginLayoutDrag,
  columnBounds,
  draggedLayoutItem,
  existingHeightBounds,
  moveColumnItem,
  moveLayoutItem,
  reorderLayoutItem,
  resizeRegions,
  spanOptions
} from '../layoutEditing';
import type { Container, ContainerComponent } from '../../../types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options: any = {}) => String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? ''))
  })
}));
vi.mock('../../../modules/registry', () => ({
  getComponentModule: () => ({
    label: 'Widget',
    icon: null,
    render: ({ component }: any) => <input aria-label={`Widget ${component.id}`} defaultValue={component.content || ''} />
  })
}));
vi.mock('../../../utils/textResolve', async importOriginal => ({
  ...(await importOriginal<any>()),
  getCurrentUserRoles: () => ['USER'],
  getCurrentUserGroups: () => []
}));

class Pointer extends MouseEvent {
  pointerId: number;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 1;
  }
}
class Drag extends MouseEvent {
  dataTransfer: DataTransfer;
  constructor(type: string, init: DragEventInit = {}) {
    super(type, init);
    this.dataTransfer = init.dataTransfer!;
  }
}
beforeEach(() => {
  vi.stubGlobal('PointerEvent', Pointer);
  vi.stubGlobal('DragEvent', Drag);
  (window as any).capiscoSelectedRow = null;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const item = (id: string, patch: Partial<ContainerComponent> = {}): ContainerComponent => ({ id, type: 'heading', content: id, ...patch });
const container = (components: ContainerComponent[], patch: Partial<Container> = {}): Container => ({
  id: 'layout',
  type: 'container',
  layout: 'full',
  components,
  ...patch
});
const transfer = () => {
  const values = new Map<string, string>();
  return {
    setData: (key: string, value: string) => values.set(key, value),
    getData: (key: string) => values.get(key) || '',
    get types() {
      return [...values.keys()];
    },
    effectAllowed: '',
    dropEffect: ''
  } as unknown as DataTransfer;
};
const props = {
  onContainerClick: vi.fn(),
  isSelected: true,
  onComponentSelect: vi.fn(),
  onComponentSettingsClick: vi.fn(),
  selectedComponentId: 'a',
  selectedComponentIds: []
};

describe('layout update contracts', () => {
  it('reorders the same objects without modifying widget configuration and ignores foreign drag scope', () => {
    const a = item('a', { properties: { queryName: 'unchanged' }, events: { selected: [] } } as any),
      b = item('b'),
      c = item('c');
    const original = [a, b, c];
    expect(reorderLayoutItem(original, 'c', 'a')).toEqual([c, a, b]);
    expect(moveLayoutItem(original, 'b', 1)).toEqual([a, c, b]);
    expect(moveLayoutItem(original, 'a', -1)).toBe(original);
    expect(reorderLayoutItem(original, 'missing', null)).toBe(original);
    expect(reorderLayoutItem(original, 'a', 'a')).toBe(original);
    const data = transfer();
    beginLayoutDrag(data, 'other', 'a');
    expect(draggedLayoutItem(data, 'layout')).toBeNull();
    expect(draggedLayoutItem(data, 'other')).toBe('a');
    expect(a.properties).toEqual({ queryName: 'unchanged' });
  });

  it('resizes regions atomically, preserves sides and partial placement, and clamps to the configured grid', () => {
    const left = item('a', { column: 0, columnSpan: 9, properties: { queryName: 'tickets' } });
    const right = item('b', { column: 9, columnSpan: 3, columnRow: 2, properties: { listenTo: 'row' } });
    const partial = item('c', { column: 10, columnSpan: 1 });
    const original = container([left, right, partial], { columnCount: 12, columnFlow: 'regions', contextColumn: 9 });
    const next = resizeRegions(original, 8)!;
    expect(next.contextColumn).toBe(8);
    expect(next.components).toEqual([
      { ...left, columnSpan: 8 },
      { ...right, column: 8, columnSpan: 4 },
      { ...partial, column: 9 }
    ]);
    expect(next.components![1].properties).toBe(right.properties);
    expect(original.components[1].column).toBe(9);
    expect(resizeRegions(original, 9)).toBeNull();
    expect(resizeRegions(original, 999)?.contextColumn).toBe(11);
    expect(resizeRegions(original, -99)?.contextColumn).toBe(1);
    expect(resizeRegions(original, NaN)).toBeNull();
    expect(columnBounds(original, right)).toMatchObject({ start: 9, regionStart: 9, regionEnd: 12, maxSpan: 3 });
    expect(existingHeightBounds(item('x'))).toBeNull();
    expect(existingHeightBounds(item('x', { gridHeight: 120, minHeight: 100, maxHeight: 160 }))).toEqual({ min: 100, max: 160 });
  });

  it('uses actual unequal tracks and a genuine zero gap for snapping', () => {
    const grid = document.createElement('div');
    grid.style.gridTemplateColumns = '100px 200px 300px';
    grid.style.columnGap = '0px';
    document.body.append(grid);
    expect(spanOptions(grid, 0, 3, 3, 12)).toEqual([
      { value: 1, pixel: 100 },
      { value: 2, pixel: 300 },
      { value: 3, pixel: 600 }
    ]);
    grid.remove();
  });

  it('updates explicit row placement when an existing region stack is reordered', () => {
    const a = item('a', { column: 9, columnSpan: 3, columnRow: 0 }),
      b = item('b', { column: 9, columnSpan: 3, columnRow: 1 });
    const original = container([a, b], { columnFlow: 'regions', columnCount: 12, contextColumn: 9 });
    expect(moveColumnItem(original, 'b', 9, 3, 'a')).toEqual([
      { ...b, columnRow: 0 },
      { ...a, columnRow: 1 }
    ]);
    expect(original.components).toEqual([a, b]);
  });
});

describe('actual FullWidthContainer controls', () => {
  it('moves existing widgets with the explicit drag handle and keyboard, through one update callback', () => {
    const changed = vi.fn();
    function Editor() {
      const [data, setData] = useState(container([item('a'), item('b')]));
      return (
        <FullWidthContainer
          {...props}
          container={data}
          editMode
          onUpdateContainer={(_id, patch) => {
            changed(patch);
            setData({ ...data, ...patch });
          }}
        />
      );
    }
    const view = render(<Editor />);
    const data = transfer();
    fireEvent.dragStart(screen.getAllByRole('button', { name: 'Move Widget (Alt+Up/Down)' })[1], { dataTransfer: data });
    const tiles = view.container.querySelectorAll<HTMLElement>('[data-full-width-item]');
    vi.spyOn(tiles[0], 'getBoundingClientRect').mockReturnValue({ top: 10, height: 50 } as DOMRect);
    fireEvent.drop(view.container.querySelector('.full-width-container')!, { dataTransfer: data, clientY: 0 });
    expect(changed).toHaveBeenCalledTimes(1);
    expect([...view.container.querySelectorAll<HTMLElement>('[data-full-width-item]')].map(node => node.dataset.fullWidthItem)).toEqual(['b', 'a']);
    fireEvent.keyDown(screen.getAllByRole('button', { name: 'Move Widget (Alt+Up/Down)' })[0], { key: 'ArrowDown', altKey: true });
    expect(changed).toHaveBeenCalledTimes(2);
    expect(changed.mock.lastCall![0].components.map((entry: any) => entry.id)).toEqual(['a', 'b']);
    expect((view.container.querySelector('[data-full-width-item]') as HTMLElement).style.minHeight).toBe('48px');
  });

  it('keeps native widget inputs out of drag initiation and does not expose editor controls in the viewer', () => {
    const changed = vi.fn(),
      data = transfer();
    const view = render(<FullWidthContainer {...props} container={container([item('a')])} editMode onUpdateContainer={changed} />);
    fireEvent.dragStart(screen.getByLabelText('Widget a'), { dataTransfer: data });
    expect(data.types).toEqual([]);
    view.rerender(<FullWidthContainer {...props} container={container([item('a')])} editMode={false} onUpdateContainer={changed} />);
    expect(screen.queryByRole('button', { name: /Move Widget/ })).toBeNull();
    expect(screen.queryByRole('slider')).toBeNull();
    expect(changed).not.toHaveBeenCalled();
    expect((view.container.querySelector('[data-full-width-item]') as HTMLElement).style.minHeight).toBe('auto');
  });
});

describe('actual ColumnsContainer resize and viewer regions', () => {
  const regional = () =>
    container([item('a', { column: 0, columnSpan: 9 }), item('b', { column: 9, columnSpan: 3, properties: { visibleWhen: '{{selection.id}}' } })], {
      columnCount: 12,
      minColumnWidth: 1,
      columnGap: 12,
      columnFlow: 'regions',
      contextColumn: 9
    });

  it('offers a real region-boundary handle, commits once on release and cancels transient movement', () => {
    const changed = vi.fn();
    const view = render(<ColumnsContainer {...props} container={regional()} editMode onUpdateContainer={changed} />);
    const grid = view.container.querySelector('#layout-section')!;
    vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue({ width: 1200 } as DOMRect);
    const handle = screen.getByRole('slider', { name: 'Resize component' });
    expect(screen.queryByRole('slider', { name: 'Resize column span' })).toBeNull();
    fireEvent.pointerDown(handle, { clientX: 897, button: 0, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 796, pointerId: 1 });
    expect(changed).not.toHaveBeenCalled();
    expect(handle).toHaveAttribute('data-resize-width', '8');
    fireEvent.pointerUp(handle, { pointerId: 1 });
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.lastCall![1]).toMatchObject({
      contextColumn: 8,
      components: [
        { id: 'a', column: 0, columnSpan: 8 },
        { id: 'b', column: 8, columnSpan: 4 }
      ]
    });
    fireEvent.pointerDown(handle, { clientX: 897, button: 0, pointerId: 2 });
    fireEvent.pointerMove(handle, { clientX: 300, pointerId: 2 });
    fireEvent.keyDown(handle, { key: 'Escape' });
    fireEvent.pointerUp(handle, { pointerId: 2 });
    expect(changed).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(changed.mock.lastCall![1].contextColumn).toBe(10);
  });

  it('resizes ordinary spans and existing heights, respecting widget height bounds', () => {
    const changed = vi.fn();
    const data = container([item('a', { column: 1, columnSpan: 1, gridHeight: 120, minHeight: 100, maxHeight: 160 })], { columnCount: 3, minColumnWidth: 1 });
    const view = render(<ColumnsContainer {...props} container={data} editMode onUpdateComponent={changed} />);
    vi.spyOn(view.container.querySelector('#layout-section')!, 'getBoundingClientRect').mockReturnValue({ width: 600 } as DOMRect);
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Resize component' }), { key: 'ArrowRight' });
    expect(changed).toHaveBeenLastCalledWith('a', 'layout', { columnSpan: 2 });
    const height = screen.getByRole('slider', { name: 'Resize component' });
    fireEvent.pointerDown(height, { clientY: 120, button: 0, pointerId: 1 });
    fireEvent.pointerMove(height, { clientY: 900, pointerId: 1 });
    expect(changed).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(height, { pointerId: 1 });
    expect(changed).toHaveBeenLastCalledWith('a', 'layout', { flowHeight: 160, gridHeight: undefined });
  });

  it.each([false, true])('commits a diagonal resize atomically (regions=%s), with one corner and no height on width-only changes', regional => {
    const changed = vi.fn();
    const a = item('a', { column: 0, columnSpan: 2 }),
      b = item('b', { column: 2, columnSpan: 1, properties: { queryName: 'unchanged' } });
    const data = container([a, b], { columnCount: 3, minColumnWidth: 1, columnGap: 0, ...(regional ? { columnFlow: 'regions', contextColumn: 2 } : {}) });
    const view = render(<ColumnsContainer {...props} container={data} editMode onUpdateComponent={changed} onUpdateContainer={changed} />);
    vi.spyOn(view.container.querySelector('#layout-section')!, 'getBoundingClientRect').mockReturnValue({ width: 600 } as DOMRect);
    vi.spyOn(view.container.querySelector('[data-flow-height]')!, 'getBoundingClientRect').mockReturnValue({ height: 230 } as DOMRect);
    const handle = screen.getByRole('slider', { name: 'Resize component' });
    expect(screen.getAllByRole('slider')).toHaveLength(1);
    fireEvent.pointerDown(handle, { clientX: 400, clientY: 300, button: 0, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 200, clientY: 380, pointerId: 1 });
    expect(changed).not.toHaveBeenCalled();
    fireEvent.pointerUp(handle, { pointerId: 1 });
    expect(changed).toHaveBeenCalledTimes(1);
    if (regional) {
      expect(changed.mock.lastCall![1]).toMatchObject({
        contextColumn: 1,
        components: [
          { id: 'a', columnSpan: 1, flowHeight: 310 },
          { id: 'b', column: 1, columnSpan: 2 }
        ]
      });
      expect(changed.mock.lastCall![1].components[1].properties).toBe(b.properties);
    } else expect(changed).toHaveBeenLastCalledWith('a', 'layout', { columnSpan: 1, flowHeight: 310, gridHeight: undefined });
    changed.mockClear();
    fireEvent.pointerDown(handle, { clientX: 400, clientY: 300, button: 0, pointerId: 2 });
    fireEvent.pointerMove(handle, { clientX: 200, clientY: 300, pointerId: 2 });
    fireEvent.pointerCancel(handle, { pointerId: 2 });
    fireEvent.pointerUp(handle, { pointerId: 2 });
    expect(changed).not.toHaveBeenCalled();
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(changed).toHaveBeenCalledTimes(1);
    const patch = changed.mock.lastCall![regional ? 1 : 2];
    expect(regional ? patch.components[0].flowHeight : patch.flowHeight).toBeUndefined();
  });

  it('reorders actual region widgets through their handle and updates explicit rows', () => {
    const changed = vi.fn();
    const data = regional();
    data.components[1].columnRow = 0;
    data.components.push(item('c', { column: 9, columnSpan: 3, columnRow: 1 }));
    const view = render(<ColumnsContainer {...props} container={data} editMode onUpdateContainer={changed} />);
    const dragged = transfer();
    fireEvent.dragStart(screen.getAllByRole('button', { name: 'Drag Widget' })[2], { dataTransfer: dragged });
    const first = view.container.querySelector<HTMLElement>('[data-column-item="b"]')!;
    vi.spyOn(first, 'getBoundingClientRect').mockReturnValue({ top: 100, height: 60 } as DOMRect);
    fireEvent.drop(view.container.querySelector('[data-column-region="context"]')!, { dataTransfer: dragged, clientY: 0 });
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.lastCall![1].components.map((entry: any) => [entry.id, entry.columnRow])).toEqual([
      ['a', undefined],
      ['c', 0],
      ['b', 1]
    ]);
  });

  it.each(['columns', 'full-width'])('measures natural content before resizing %s, previews without commits, and cancels cleanly', layoutType => {
    const changed = vi.fn();
    const Layout = layoutType === 'columns' ? ColumnsContainer : FullWidthContainer;
    const view = render(<Layout {...props} container={container([item('a')], { layoutType, columnCount: 3 })} editMode onUpdateComponent={changed} />);
    const content = view.container.querySelector<HTMLElement>('[data-flow-height]')!;
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue({ height: 230 } as DOMRect);
    const height = screen.getByRole('slider', { name: 'Resize component' });
    expect(height.style.right).toBe('0px');
    expect(height.style.bottom).toBe('0px');
    expect(height.style.left).toBe('');
    expect(screen.getAllByRole('slider')).toHaveLength(1);
    expect(height.style.height).toBe('24px');
    expect(content.style.height).toBe('');
    expect(changed).not.toHaveBeenCalled();
    fireEvent.pointerDown(height, { clientY: 300, button: 0, pointerId: 1 });
    fireEvent.pointerMove(height, { clientY: 380, pointerId: 1 });
    expect(content.style.height).toBe('310px');
    expect(changed).not.toHaveBeenCalled();
    fireEvent.keyDown(height, { key: 'Escape' });
    fireEvent.pointerUp(height, { pointerId: 1 });
    expect(content.style.height).toBe('');
    expect(changed).not.toHaveBeenCalled();
    fireEvent.pointerDown(height, { clientY: 300, button: 0, pointerId: 2 });
    fireEvent.pointerMove(height, { clientY: 380, pointerId: 2 });
    fireEvent.pointerUp(height, { pointerId: 2 });
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.lastCall![2]).toMatchObject({ flowHeight: 310 });
  });

  it.each(['columns', 'full-width'])('preserves the authored content height after publish/reload in %s and hides the grip in Viewer', layoutType => {
    const Layout = layoutType === 'columns' ? ColumnsContainer : FullWidthContainer;
    const data = JSON.parse(JSON.stringify(container([item('a', { flowHeight: 360 })], { layoutType, columnCount: 3 })));
    const view = render(<Layout {...props} container={data} editMode onUpdateComponent={vi.fn()} />);
    expect(view.container.querySelector<HTMLElement>('[data-flow-height]')!.style.height).toBe('360px');
    view.rerender(<Layout {...props} container={data} editMode={false} onUpdateComponent={vi.fn()} />);
    expect(view.container.querySelector<HTMLElement>('[data-flow-height]')!.style.height).toBe('360px');
    expect(screen.queryByRole('slider')).toBeNull();
  });

  it.each(['columns', 'full-width'])('respects resizable=false in %s', layoutType => {
    const Layout = layoutType === 'columns' ? ColumnsContainer : FullWidthContainer;
    render(<Layout {...props} container={container([item('a', { resizable: false })], { layoutType, columnCount: 3 })} editMode onUpdateComponent={vi.fn()} />);
    expect(screen.queryByRole('slider', { name: 'Resize component' })).toBeNull();
  });

  it('does not overwrite desktop spans while responsive columns are stacked', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private notify: any) {}
        observe() {
          this.notify([{ contentRect: { width: 100 } }]);
        }
        disconnect() {}
      }
    );
    const changed = vi.fn();
    render(
      <ColumnsContainer
        {...props}
        container={container([item('a', { column: 1, columnSpan: 2 })], { columnCount: 3, minColumnWidth: 320 })}
        editMode
        onUpdateComponent={changed}
      />
    );
    expect(screen.queryByRole('slider', { name: 'Resize column span' })).toBeNull();
    expect(changed).not.toHaveBeenCalled();
  });

  it('keeps a region widget mounted while its split changes', () => {
    function Editor() {
      const [data, setData] = useState(regional());
      return <ColumnsContainer {...props} container={data} editMode onUpdateContainer={(_id, patch) => setData({ ...data, ...patch })} />;
    }
    render(<Editor />);
    fireEvent.change(screen.getByLabelText('Widget a'), { target: { value: 'Transient widget state' } });
    const grid = document.querySelector('#layout-section')!;
    vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue({ width: 1200 } as DOMRect);
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Resize component' }), { key: 'ArrowLeft' });
    expect(screen.getByLabelText('Widget a')).toHaveValue('Transient widget state');
  });

  it('reclaims a hidden context region, including its outer width, while preserving inner columns', () => {
    const view = render(<ColumnsContainer {...props} container={regional()} editMode={false} />);
    expect(view.container.querySelector('[data-column-region="context"]')).toBeNull();
    const primary = view.container.querySelector<HTMLElement>('[data-column-region="primary"]')!;
    expect(primary.style.gridColumn).toBe('1 / span 12');
    expect(primary.style.gridTemplateColumns).toBe('repeat(9, minmax(0,1fr))');
    expect(screen.queryByLabelText('Widget b')).toBeNull();
    expect(screen.queryByRole('slider')).toBeNull();
  });

  it('reclaims a role-hidden primary region, handles both hidden, but keeps both in the editor', () => {
    const data = regional();
    data.components[0].properties = { visibleRoles: 'ADMIN' };
    (window as any).capiscoSelectedRow = { id: 'selected' };
    const view = render(<ColumnsContainer {...props} container={data} editMode={false} />);
    expect(view.container.querySelector('[data-column-region="primary"]')).toBeNull();
    expect(view.container.querySelector<HTMLElement>('[data-column-region="context"]')!.style.gridColumn).toBe('1 / span 12');
    data.components[1].properties = { visibleWhen: 'false' };
    view.rerender(<ColumnsContainer {...props} container={{ ...data }} editMode={false} />);
    expect(view.container.querySelectorAll('[data-column-region]')).toHaveLength(0);
    view.rerender(<ColumnsContainer {...props} container={data} editMode onUpdateContainer={vi.fn()} />);
    expect(view.container.querySelectorAll('[data-column-region]')).toHaveLength(2);
    expect(screen.getByLabelText('Widget a')).toBeInTheDocument();
    expect(screen.getByLabelText('Widget b')).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Resize component' })).toBeInTheDocument();
  });
});
