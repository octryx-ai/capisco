import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import type { Container } from '../../types';
import { PageIdentityContext } from '../../hooks/PageIdentityContext';
import { FreeGridContainer } from '../FreeGridContainer';
import { commitSession } from '../preview';
import { firstOverlap } from '../layout';
import { freeGridOf, isFreeGrid, itemsOf } from '../model';
import { newGridSection } from '../sections';
import type { DragSession } from '../dragSession';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => String(o?.defaultValue || k).replace(/\{\{(\w+)\}\}/g, (_: string, x: string) => String(o?.[x] ?? '')) })
}));
vi.mock('../../modules/registry', () => ({
  getComponentModule: (type: string) => ({ label: type, render: ({ component }: any) => <div>{component.id}</div> })
}));
vi.mock('../../components/canvas/BoundRender', () => ({ BoundRender: ({ module, rprops }: any) => module.render(rprops) }));

let observedWidth = 1200;
beforeEach(() => {
  observedWidth = 1200;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: ResizeObserverCallback) {}
      observe() {
        this.callback([{ contentRect: { width: observedWidth } } as any], this as any);
      }
      disconnect() {}
    }
  );
  window.localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const props = (over: Partial<React.ComponentProps<typeof FreeGridContainer>> = {}): React.ComponentProps<typeof FreeGridContainer> => ({
  container: section(),
  onContainerClick: () => {},
  onComponentSelect: () => {},
  onComponentSettingsClick: () => {},
  isSelected: false,
  selectedComponentIds: [],
  selectedComponentId: null,
  editMode: true,
  onUpdateContainer: vi.fn(),
  ...over
});

/** Two key figures side by side, a chart below them; 24 columns of 50 px (1200 px reference), rows of 10 px. */
const section = (fields: Partial<Container> = {}): Container =>
  newGridSection({
    id: 'kpis',
    components: [
      { id: 'a', type: 'bignumber', gridX: 0, gridY: 0, gridWidth: 300, gridHeight: 120 },
      { id: 'b', type: 'bignumber', gridX: 300, gridY: 0, gridWidth: 300, gridHeight: 120 },
      { id: 'chart', type: 'chart', gridX: 0, gridY: 120, gridWidth: 1200, gridHeight: 300 }
    ],
    ...fields
  });

const tile = (r: ReturnType<typeof render>, id: string) => r.container.querySelector(`[data-component-id="${id}"]`) as HTMLElement | null;
const ids = (r: ReturnType<typeof render>) => Array.from(r.container.querySelectorAll('[data-component-id]')).map(e => e.getAttribute('data-component-id'));
const written = (spy: any) => new Map((spy.mock.calls.at(-1)[1].components as any[]).map(c => [c.id, c]));

describe('keyboard on a focused tile (edit mode)', () => {
  test('arrows move it a column; neighbours make room', () => {
    const update = vi.fn();
    const r = render(<FreeGridContainer {...props({ onUpdateContainer: update, container: section({ autoCompact: undefined }) })} />);
    const b = tile(r, 'b')!;
    b.focus();
    fireEvent.keyDown(b, { key: 'ArrowRight' });
    expect(written(update).get('b')).toMatchObject({ gridX: 350, gridY: 0, gridWidth: 300 });
    fireEvent.keyDown(b, { key: 'ArrowLeft' });
    const left = written(update);
    // one column left of where it was covers "a": "a" makes room below it
    expect(left.get('b')).toMatchObject({ gridX: 250 });
    expect(left.get('a')).toMatchObject({ gridX: 0, gridY: 120 });
  });
  test('Shift + arrows resize it; what is below moves down', () => {
    const update = vi.fn();
    const r = render(<FreeGridContainer {...props({ onUpdateContainer: update })} />);
    const a = tile(r, 'a')!;
    fireEvent.keyDown(a, { key: 'ArrowRight', shiftKey: true });
    expect(written(update).get('a')).toMatchObject({ gridWidth: 350, gridHeight: 120 });
    fireEvent.keyDown(a, { key: 'ArrowDown', shiftKey: true });
    const higher = written(update);
    expect(higher.get('a')).toMatchObject({ gridHeight: 140 });
    expect(higher.get('chart')).toMatchObject({ gridY: 140 });
    const cells = itemsOf([...higher.values()] as any, freeGridOf(section()));
    expect(firstOverlap(cells)).toBeNull();
  });
  test('the arrows of a field inside a tile, and arrows in view mode, change nothing', () => {
    const update = vi.fn();
    const r = render(<FreeGridContainer {...props({ onUpdateContainer: update })} />);
    const inner = document.createElement('input');
    tile(r, 'a')!.appendChild(inner);
    fireEvent.keyDown(inner, { key: 'ArrowRight' });
    r.rerender(<FreeGridContainer {...props({ onUpdateContainer: update, editMode: false })} />);
    fireEvent.keyDown(tile(r, 'a')!, { key: 'ArrowRight' });
    expect(update).not.toHaveBeenCalled();
  });
});

describe('sections', () => {
  const titled = section({ sectionTitle: 'Key figures' });
  const viewOf = (container: Container) => (
    <PageIdentityContext.Provider value={262}>
      <FreeGridContainer {...props({ container, editMode: false })} />
    </PageIdentityContext.Provider>
  );

  test("a titled section folds in the view; the viewer's choice is kept for the next visit", () => {
    const r = render(viewOf(titled));
    const toggle = r.getByRole('button', { name: 'Key figures' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(ids(r)).toEqual(['a', 'b', 'chart']);
    fireEvent.click(toggle);
    expect(ids(r)).toEqual([]);
    expect(r.container.textContent).toContain('3 tiles');
    r.unmount();
    const again = render(viewOf(titled));
    expect(again.getByRole('button', { name: 'Key figures' }).getAttribute('aria-expanded')).toBe('false');
    expect(ids(again)).toEqual([]);
  });

  test('"starts folded" applies until the viewer opens it; folding works in edit mode too', () => {
    const r = render(viewOf({ ...titled, sectionCollapsed: true }));
    expect(ids(r)).toEqual([]);
    fireEvent.click(r.getByRole('button', { name: 'Key figures' }));
    expect(ids(r)).toEqual(['a', 'b', 'chart']);
    r.unmount();
    const edit = render(
      <PageIdentityContext.Provider value={262}>
        <FreeGridContainer {...props({ container: titled })} />
      </PageIdentityContext.Provider>
    );
    fireEvent.click(edit.getByRole('button', { name: 'Fold section' }));
    expect(ids(edit)).toEqual([]);
  });

  test('a section without a title shows no title bar in the view and does not fold', () => {
    const r = render(viewOf(section()));
    expect(r.container.querySelector('.apb-fg-head')).toBeNull();
    expect(ids(r)).toEqual(['a', 'b', 'chart']);
  });

  test('edit mode: the title is a field; a new title is written to the section', () => {
    const update = vi.fn();
    const r = render(<FreeGridContainer {...props({ onUpdateContainer: update })} />);
    const field = r.getByRole('textbox', { name: 'Section title' });
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'Today' } });
    fireEvent.blur(field);
    expect(update).toHaveBeenCalledWith('kpis', { sectionTitle: 'Today' });
  });
});

describe('view', () => {
  test('narrow screens: one column in reading order', () => {
    observedWidth = 400;
    const container = section({
      components: [
        { id: 'right', type: 'text', gridX: 600, gridY: 0, gridWidth: 600, gridHeight: 100 },
        { id: 'below', type: 'text', gridX: 0, gridY: 200, gridWidth: 1200, gridHeight: 100 },
        { id: 'left', type: 'text', gridX: 0, gridY: 0, gridWidth: 600, gridHeight: 100 }
      ]
    });
    const r = render(<FreeGridContainer {...props({ container, editMode: false })} />);
    expect(r.container.querySelector('.apb-fg-stack')).not.toBeNull();
    expect(ids(r)).toEqual(['left', 'right', 'below']);
  });

  test('readers see the tiles only: no tools, no corner, no title field, nothing to add', () => {
    const r = render(<FreeGridContainer {...props({ container: section({ sectionTitle: 'Key figures' }), editMode: false })} />);
    expect(
      r.container.querySelector('.apb-tile-strip, .apb-fg-corner, .apb-fg-head__input, .apb-fg-head__menu, .apb-add-tile-slot, .apb-cond-switch')
    ).toBeNull();
    expect(tile(r, 'a')!.getAttribute('tabindex')).toBeNull();
  });

  test('a tile hidden by its condition leaves no gap when its section fills up', () => {
    const container = section({
      components: [
        { id: 'top', type: 'text', gridX: 0, gridY: 0, gridWidth: 1200, gridHeight: 100, properties: { visibleWhen: 'false' } },
        { id: 'next', type: 'text', gridX: 0, gridY: 100, gridWidth: 1200, gridHeight: 100 }
      ]
    });
    const r = render(<FreeGridContainer {...props({ container, editMode: false })} />);
    expect(ids(r)).toEqual(['next']);
    expect((r.container.querySelector('[data-slot-cell="next"]') as HTMLElement).style.top).toBe('0px');
  });
});

describe('alternatives on one place (edit mode)', () => {
  const pair = () =>
    section({
      components: [
        {
          id: 'fig',
          type: 'bignumber',
          gridX: 0,
          gridY: 0,
          gridWidth: 300,
          gridHeight: 120,
          properties: { visibleWhen: '{{ queries.q.loading || queries.q.data[0]?.value != null }}' }
        },
        {
          id: 'fig-empty',
          type: 'stat',
          gridX: 0,
          gridY: 0,
          gridWidth: 300,
          gridHeight: 120,
          properties: { visibleWhen: '{{ !queries.q.loading && queries.q.data[0]?.value == null }}' }
        },
        { id: 'other', type: 'bignumber', gridX: 300, gridY: 0, gridWidth: 300, gridHeight: 120 }
      ]
    });

  test('one slot with the switch "shows now: value ⇄ hint"; flipping shows the other tile on the same place', () => {
    const r = render(<FreeGridContainer {...props({ container: pair() })} />);
    const slot = r.container.querySelector('[data-slot="fig fig-empty"]') as HTMLElement;
    expect(slot.querySelector('.apb-cond-switch__label')!.textContent).toBe('shows now:');
    expect(Array.from(slot.querySelectorAll('.apb-cond-switch button')).map(b => b.textContent)).toEqual(['value', 'hint']);
    expect(r.container.querySelectorAll('[data-component-id="fig"], [data-component-id="fig-empty"]')).toHaveLength(1);
    const before = slot.querySelector('[data-component-id]')!.getAttribute('data-component-id');
    const other = Array.from(slot.querySelectorAll('.apb-cond-switch button')).find(b => b.getAttribute('aria-pressed') === 'false') as HTMLElement;
    fireEvent.click(other);
    const after = slot.querySelector('[data-component-id]')!.getAttribute('data-component-id');
    expect(after).not.toBe(before);
    expect([before, after].sort()).toEqual(['fig', 'fig-empty']);
  });

  test('moving the slot moves both tiles - they stay on one place', () => {
    const update = vi.fn();
    const r = render(<FreeGridContainer {...props({ container: { ...pair(), autoCompact: undefined }, onUpdateContainer: update })} />);
    const shown = r.container.querySelector('[data-slot="fig fig-empty"] [data-component-id]') as HTMLElement;
    fireEvent.keyDown(shown, { key: 'ArrowDown' });
    const next = written(update);
    expect(next.get('fig')).toMatchObject({ gridX: 0, gridY: 20 });
    expect(next.get('fig-empty')).toMatchObject({ gridX: 0, gridY: 20 });
  });
});

describe('drag between sections', () => {
  test('a tile dropped into another section leaves the first and takes a free cell in the second; one change for the history', () => {
    const one = section();
    const two = newGridSection({ id: 'more', components: [{ id: 'table', type: 'aggrid', gridX: 0, gridY: 0, gridWidth: 1200, gridHeight: 340 }] });
    const session: DragSession = {
      kind: 'move',
      sourceId: 'kpis',
      slotId: 'b',
      memberIds: ['b'],
      w: 6,
      h: 12,
      start: { x: 0, y: 0 },
      pointer: { x: 0, y: 0 },
      targetId: 'more',
      cell: { x: 0, y: 0 },
      toEnd: false
    };
    const next = commitSession([one, two], session)!;
    expect(next[0].components.map(c => c.id)).toEqual(['a', 'chart']);
    expect(next[1].components.map(c => c.id)).toEqual(['table', 'b']);
    // dropped on top of the table: the table makes room below it
    const cells = new Map(itemsOf(next[1].components, freeGridOf(next[1])).map(i => [i.id, i]));
    expect(cells.get('b')).toMatchObject({ x: 0, y: 0, w: 6, h: 12 });
    expect(cells.get('table')).toMatchObject({ y: 12 });
    // the first section fills up the place "b" left
    expect(firstOverlap([...cells.values()])).toBeNull();
    // dropped on the title bar: at the end of that section
    const end = commitSession([one, two], { ...session, cell: null, toEnd: true })!;
    expect(itemsOf(end[1].components, freeGridOf(end[1])).find(i => i.id === 'b')).toMatchObject({ x: 0, y: 34 });
  });
  test('released over nothing that takes it: nothing changes', () => {
    const session = {
      kind: 'move',
      sourceId: 'kpis',
      slotId: 'b',
      memberIds: ['b'],
      w: 6,
      h: 12,
      start: { x: 0, y: 0 },
      pointer: { x: 0, y: 0 },
      targetId: null,
      cell: null,
      toEnd: false
    } as DragSession;
    expect(commitSession([section()], session)).toBeNull();
  });
});

test('only sections marked as free grid use it: legacy free-grid, columns and full-width sections keep their renderer', () => {
  expect(isFreeGrid(newGridSection())).toBe(true);
  expect(isFreeGrid({ id: 'x', type: 'container', layout: 'grid', components: [] })).toBe(false);
  expect(isFreeGrid({ id: 'x', type: 'container', layout: '', layoutType: 'absolute-grid', components: [] })).toBe(false);
  expect(isFreeGrid({ id: 'x', type: 'container', layout: '', layoutType: 'columns', freeGrid: {}, components: [] })).toBe(false);
  act(() => undefined);
});
