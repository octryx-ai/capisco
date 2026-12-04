import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import { ColumnsContainer } from '../../canvas/ColumnsContainer';
import { TileChromeContext } from '../tileEvents';
import { conditionKind, variantNames } from '../conditionWords';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => String(o?.defaultValue || k).replace(/\{\{(\w+)\}\}/g, (_: string, x: string) => String(o?.[x] ?? '')) })
}));
vi.mock('../../../modules/registry', () => ({ getComponentModule: () => ({ label: 'Tile', render: ({ component }: any) => <div>{component.id}</div> }) }));
vi.mock('../../canvas/BoundRender', () => ({ BoundRender: ({ module, rprops }: any) => module.render(rprops) }));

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
const t = (k: string, o?: any) => String(o?.defaultValue || k).replace(/\{\{(\w+)\}\}/g, (_: string, x: string) => String(o?.[x] ?? ''));

/** A generated "tile or empty" pair: the figure while loading or with a value, else the message. */
const FIGURE_WHEN = '{{ queries.requests.loading || queries.requests.data[0]?.value != null }}';
const MESSAGE_WHEN = '{{ !queries.requests.loading && queries.requests.data[0]?.value == null }}';

/** A monitoring page: a figure and its "no requests" message on the same cell. Literal conditions
 * here say what the page shows now: the message. */
const monitoringPage = (figureWhen = 'false', messageWhen = 'true') =>
  ({
    id: 'kpis',
    type: 'container',
    layout: '',
    layoutType: 'columns',
    columnCount: 12,
    columnGap: 16,
    minColumnWidth: 58,
    columnFlow: 'rows',
    components: [
      { id: 'requests', type: 'bignumber', content: '', column: 0, columnSpan: 3, columnRow: 0, properties: { label: 'Requests', visibleWhen: figureWhen } },
      {
        id: 'requests-empty',
        type: 'stat',
        content: '',
        column: 0,
        columnSpan: 3,
        columnRow: 0,
        properties: { label: 'Requests', value: 'No requests (5 min)', visibleWhen: messageWhen }
      },
      { id: 'latency', type: 'bignumber', content: '', column: 3, columnSpan: 3, columnRow: 0, properties: { label: 'Latency' } }
    ]
  }) as any;

const el = (r: ReturnType<typeof render>, id: string) => r.container.querySelector(`[data-component-id="${id}"]`) as HTMLElement | null;

describe('conditions in words', () => {
  test('the generated shapes read as "data" / "no data", anything else as a condition', () => {
    expect(conditionKind(FIGURE_WHEN)).toBe('data');
    expect(conditionKind(MESSAGE_WHEN)).toBe('noData');
    expect(conditionKind('{{queries.ticketFeedback?.data?.length > 0}}')).toBe('data');
    expect(conditionKind('{{ queries.rows.data.length === 0 }}')).toBe('noData');
    expect(conditionKind("{{queries.meta?.data?.[0]?.cheapest_text > ''}}")).toBe('data');
    expect(conditionKind('{{ queries.rate.loading || queries.rate.data[0]?.value >= 1 || queries.rate.data[0]?.value === 0 }}')).toBe('other');
    expect(conditionKind('{{params.modelOperationId}}')).toBe('other');
  });
  test('alternatives are named value / hint, others numbered, names stay unique', () => {
    const tile = (when: string) => ({ id: when, type: 'stat', properties: { visibleWhen: when } }) as any;
    expect(variantNames([tile(FIGURE_WHEN), tile(MESSAGE_WHEN)], t)).toEqual(['value', 'hint']);
    expect(variantNames([tile('{{ a >= 1 }}'), tile('{{ a < 1 }}'), tile(MESSAGE_WHEN)], t)).toEqual(['variant 1', 'variant 2', 'hint']);
    expect(variantNames([tile(FIGURE_WHEN), tile(FIGURE_WHEN)], t)).toEqual(['value 1', 'value 2']);
  });
});

describe('alternatives on one cell in the editor', () => {
  test('one slot, the tile the page shows now, and a switch to the other one', () => {
    const r = render(<ColumnsContainer {...props} editMode container={monitoringPage()} />);
    const slot = r.container.querySelector('[data-same-place="requests requests-empty"]') as HTMLElement;
    expect(slot).not.toBeNull();
    // the message is what the page shows now; the figure waits behind the switch (not stacked below it)
    expect(el(r, 'requests-empty')).not.toBeNull();
    expect(el(r, 'requests')).toBeNull();
    const buttons = Array.from(slot.querySelectorAll('.apb-cond-switch button')) as HTMLButtonElement[];
    expect(buttons.map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    fireEvent.click(buttons[0]);
    expect(el(r, 'requests')).not.toBeNull();
    expect(el(r, 'requests-empty')).toBeNull();
    // the slot keeps its grid cell; the other tiles of the row keep theirs
    expect(slot.parentElement!.style.gridColumn).toBe('1 / span 3');
    expect(el(r, 'latency')!.parentElement).not.toBe(slot.parentElement);
    // the switch says it, the tile carries no badge of its own
    expect(el(r, 'requests')!.querySelector('.apb-tile-condition')).toBeNull();
  });

  test('the switch names the generated alternatives and says the condition in words, the expression in the tooltip', () => {
    const r = render(<ColumnsContainer {...props} editMode container={monitoringPage(FIGURE_WHEN, MESSAGE_WHEN)} />);
    const sw = r.container.querySelector('.apb-cond-switch') as HTMLElement;
    expect(sw.textContent).toContain('shows now:');
    expect(Array.from(sw.querySelectorAll('button')).map(b => b.textContent)).toEqual(['value', 'hint']);
    const words = sw.querySelector('.apb-cond-switch__when') as HTMLElement;
    const shown = sw.querySelector('button[aria-pressed="true"]')!.textContent;
    expect(words.textContent).toBe(shown === 'value' ? 'when there is data' : 'when there is no data');
    expect(words.title).toContain('queries.requests.data[0]?.value');
    expect(sw.textContent).not.toContain('queries.');
  });

  test('more than two alternatives (a rate tile): one short list instead of a row of names', () => {
    const rate = {
      ...monitoringPage(),
      components: ['one', 'two', 'tiny', 'empty'].map((id, i) => ({
        id,
        type: 'stat',
        column: 0,
        columnSpan: 3,
        columnRow: 0,
        properties: { visibleWhen: i === 3 ? MESSAGE_WHEN : `{{ ${i === 0 ? 'true' : 'false'} }}` }
      }))
    } as any;
    const r = render(<ColumnsContainer {...props} editMode container={rate} />);
    const list = r.container.querySelector('.apb-cond-switch select') as HTMLSelectElement;
    expect(Array.from(list.options).map(o => o.textContent)).toEqual(['variant 1', 'variant 2', 'variant 3', 'hint']);
    expect(list.value).toBe('one');
    fireEvent.change(list, { target: { value: 'empty' } });
    expect(el(r, 'empty')).not.toBeNull();
    expect(el(r, 'one')).toBeNull();
  });

  test('regions: alternatives on the same cell are one slot in its cell', () => {
    const regions = { ...monitoringPage(), columnFlow: 'regions', contextColumn: 8 };
    const r = render(<ColumnsContainer {...props} editMode container={regions} />);
    const slot = r.container.querySelector('[data-same-place="requests requests-empty"]') as HTMLElement;
    expect(slot.style.gridRow).toBe('1 / span 1');
    expect(r.container.querySelectorAll('[data-component-id="requests"], [data-component-id="requests-empty"]')).toHaveLength(1);
  });

  test('a single conditional tile says its condition in a few words, not the expression', () => {
    const one = {
      ...monitoringPage(),
      components: [{ id: 'chart', type: 'chart', column: 0, columnSpan: 12, columnRow: 1, properties: { visibleWhen: '{{queries.x?.data?.length > 0}}' } }]
    } as any;
    const r = render(<ColumnsContainer {...props} editMode container={one} />);
    const badge = el(r, 'chart')!.querySelector('.apb-tile-condition') as HTMLElement;
    expect(badge.textContent).toBe('when there is data');
    expect(badge.title).toContain('queries.x?.data?.length > 0');
  });
});

test('the view is unchanged: one tile per cell, chosen by the condition, no editor chrome and no menu outside the builder', () => {
  const r = render(<ColumnsContainer {...props} editMode={false} container={monitoringPage()} />);
  expect(el(r, 'requests')).toBeNull();
  const empty = el(r, 'requests-empty')!;
  expect(empty.parentElement!.style.gridRow).toBe('1 / span 1');
  expect(empty.parentElement!.style.gridColumn).toBe('1 / span 3');
  expect(
    r.container.querySelector('.apb-tile-strip, .apb-tile-condition, .apb-cond-switch, .apb-tile-viewmenu, .apb-add-tile-slot, .apb-tile-insert')
  ).toBeNull();
  expect(empty.getAttribute('tabindex')).toBeNull();
  expect(empty.style.overflow).toBe('hidden');
});

test('in the edit view each tile is focusable and its tools wait for hover or focus; the builder view offers only the reduced menu on data tiles', () => {
  const r = render(<ColumnsContainer {...props} editMode container={monitoringPage()} />);
  const latency = el(r, 'latency')!;
  expect(latency.getAttribute('tabindex')).toBe('0');
  expect(latency.querySelector('.apb-tile-strip')).not.toBeNull();
  expect(latency.querySelector('.apb-tile-strip [aria-haspopup="menu"]')).not.toBeNull();
  expect(r.container.querySelector('.apb-add-tile-slot')).not.toBeNull();
  r.unmount();
  const view = render(
    <TileChromeContext.Provider value={{ canEdit: false, menuInView: true }}>
      <ColumnsContainer {...props} editMode={false} container={monitoringPage()} />
    </TileChromeContext.Provider>
  );
  expect(el(view, 'latency')!.querySelector('.apb-tile-viewmenu [aria-haspopup="menu"]')).not.toBeNull();
  expect(view.container.querySelector('.apb-tile-strip, .apb-add-tile-slot')).toBeNull();
});
