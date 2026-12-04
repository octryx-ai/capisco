import React from 'react';
import { render, act } from '@testing-library/react';
const state = vi.hoisted(() => ({ resize: null as any, t: (k: string, o: any) => o?.defaultValue || k }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: state.t }) }));
vi.mock('../../../modules/registry', () => ({ getComponentModule: () => ({ render: ({ component }: any) => <div>{component.id}</div> }) }));
vi.mock('../BoundRender', () => ({ BoundRender: ({ module, rprops }: any) => module.render(rprops) }));
import { ColumnsContainer } from '../ColumnsContainer';
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: any) {
        state.resize = cb;
      }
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
  selectedComponentId: null,
  editMode: false
};
const items = [
  { id: 'summary', type: 'text', column: 0, columnSpan: 8, columnRow: 0 },
  { id: 'evidence', type: 'text', column: 0, columnSpan: 8, columnRow: 1 },
  { id: 'map', type: 'text', column: 8, columnSpan: 4, columnRow: 0, columnRowSpan: 3 }
];
test('default independent stacks retain their existing grouping', () => {
  const r = render(
    <ColumnsContainer {...props} container={{ id: 'c', type: 'container', layout: 'full', columnCount: 12, minColumnWidth: 65, components: items }} />
  );
  const summary = r.container.querySelector('[data-component-id="summary"]')!;
  const evidence = r.container.querySelector('[data-component-id="evidence"]')!;
  expect(summary.parentElement).toBe(evidence.parentElement);
  expect(summary.parentElement!.style.gridRow).toBe('');
});
test('aligned flow places a single context rail across real content rows and stacks on mobile', () => {
  const r = render(
    <ColumnsContainer
      {...props}
      container={{ id: 'c', type: 'container', layout: 'full', columnCount: 12, minColumnWidth: 65, columnFlow: 'rows', components: items }}
    />
  );
  const map = r.container.querySelector('[data-component-id="map"]')!;
  expect(map.parentElement!.style.gridColumn).toBe('9 / span 4');
  expect(map.parentElement!.style.gridRow).toBe('1 / span 3');
  act(() => state.resize([{ contentRect: { width: 280 } }]));
  const stacked = r.container.querySelector('[data-component-id="map"]')!;
  expect(stacked.parentElement!.style.gridColumn).toBe('1 / span 1');
  expect(stacked.parentElement!.style.gridRow).toBe('');
  expect(r.container.querySelectorAll('[data-component-id]')).toHaveLength(3);
});
test('primary and context regions have independent row grids with flat widget IDs', () => {
  const r = render(
    <ColumnsContainer
      {...props}
      container={{
        id: 'c',
        type: 'container',
        layout: 'full',
        columnCount: 12,
        minColumnWidth: 65,
        columnFlow: 'regions',
        contextColumn: 8,
        components: [
          ...items.slice(0, 2),
          { id: 'context-summary', type: 'text', column: 8, columnSpan: 4, columnRow: 0 },
          { id: 'context-map', type: 'text', column: 8, columnSpan: 4, columnRow: 1 }
        ]
      }}
    />
  );
  const primary = r.container.querySelector('[data-component-id="summary"]')!;
  const summary = r.container.querySelector('[data-component-id="context-summary"]')!;
  const map = r.container.querySelector('[data-component-id="context-map"]')!;
  expect(summary.parentElement).toBe(map.parentElement);
  expect(summary.parentElement).not.toBe(primary.parentElement);
  expect((map as HTMLElement).style.gridRow).toBe('2 / span 1');
  expect(map.parentElement!.style.gridColumn).toBe('9 / span 4');
});

test('section tabs switch mounted content while retaining shared context and support keyboard navigation', () => {
  const r = render(
    <ColumnsContainer
      {...props}
      container={{
        id: 'sections',
        type: 'container',
        layout: '',
        columnCount: 12,
        minColumnWidth: 65,
        columnFlow: 'regions',
        contextColumn: 8,
        sectionTabs: JSON.stringify([
          { id: 'overview', label: 'Overview' },
          { id: 'history', label: 'History' }
        ]),
        components: [
          { id: 'facts', type: 'text', column: 0, columnSpan: 8, properties: { sectionTab: 'overview' } },
          { id: 'history', type: 'text', column: 0, columnSpan: 8, properties: { sectionTab: 'history' } },
          { id: 'assistant', type: 'text', column: 8, columnSpan: 4 }
        ]
      }}
    />
  );
  expect(r.queryByText('facts')).not.toBeNull();
  expect(r.queryByText('history')).toBeNull();
  act(() => r.getByRole('tab', { name: 'History' }).click());
  expect(r.queryByText('facts')).toBeNull();
  expect(r.queryByText('history')).not.toBeNull();
  expect(r.queryByText('assistant')).not.toBeNull();
  act(() => r.getByRole('tab', { name: 'History' }).dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true })));
  expect(r.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')).toBe('true');
});

test('region widgets without explicit rows use automatic placement and translated container disclosure', () => {
  const r = render(
    <ColumnsContainer
      {...props}
      container={{
        id: 'auto',
        type: 'container',
        layout: '',
        columnCount: 12,
        minColumnWidth: 65,
        columnFlow: 'regions',
        contextColumn: 8,
        collapsible: true,
        disclosureTitle: 't:historySource.historySourceDetails',
        components: [
          { id: 'one', type: 'text', column: 8, columnSpan: 4 },
          { id: 'two', type: 'text', column: 8, columnSpan: 4 }
        ]
      }}
    />
  );
  expect(r.getByText('historySource.historySourceDetails')).not.toBeNull();
  expect(r.container.querySelector('[data-component-id="one"]')?.getAttribute('style')).not.toContain('grid-row:');
  expect(r.container.querySelector('[data-component-id="two"]')?.getAttribute('style')).not.toContain('grid-row:');
});

test('editor isolates sections with identical positions and targets new palette drops to the active section', () => {
  const drop = vi.fn();
  const r = render(
    <ColumnsContainer
      {...props}
      editMode
      onExternalDrop={drop}
      container={{
        id: 'edit-sections',
        type: 'container',
        layout: '',
        columnCount: 12,
        minColumnWidth: 65,
        columnFlow: 'regions',
        contextColumn: 8,
        sectionTabs: JSON.stringify([
          { id: 'overview', label: 'Overview' },
          { id: 'history', label: 'History' }
        ]),
        components: [
          { id: 'facts', type: 'text', column: 0, columnSpan: 8, columnRow: 0, properties: { sectionTab: 'overview' } },
          { id: 'history-widget', type: 'text', column: 0, columnSpan: 8, columnRow: 0, properties: { sectionTab: 'history' } },
          { id: 'shared', type: 'text', column: 8, columnSpan: 4 }
        ]
      }}
    />
  );
  expect(r.container.querySelector('[data-component-id="history-widget"]')).toBeNull();
  act(() => r.getByRole('tab', { name: 'History' }).click());
  expect(r.container.querySelector('[data-component-id="facts"]')).toBeNull();
  expect(r.container.querySelector('[data-component-id="shared"]')).not.toBeNull();
  const region = r.container.querySelector('[data-component-id="history-widget"]')!.parentElement!;
  const event = new Event('drop', { bubbles: true });
  Object.defineProperty(event, 'dataTransfer', { value: { getData: (key: string) => (key === 'isNew' ? 'true' : '') } });
  act(() => region.dispatchEvent(event));
  expect(drop).toHaveBeenCalledWith(expect.anything(), 'edit-sections', 'history');
});

test('editor automatically stacks expanded disclosure widgets that share viewer rows', () => {
  const r = render(
    <ColumnsContainer
      {...props}
      editMode
      container={{
        id: 'details',
        type: 'container',
        layout: '',
        columnCount: 12,
        minColumnWidth: 65,
        columnFlow: 'regions',
        contextColumn: 8,
        components: ['one', 'two'].map(id => ({
          id,
          type: 'text',
          column: 0,
          columnSpan: 8,
          columnRow: 1,
          properties: { collapsible: true, disclosureGroup: 'source' }
        }))
      }}
    />
  );
  for (const id of ['one', 'two']) expect((r.container.querySelector('[data-component-id="' + id + '"]') as HTMLElement).style.gridRow).toBe('');
});

test('alternative widgets at the same row keep distinct React identities while visibility changes', () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  const container = (executed: boolean) => ({
    id: 'execution',
    type: 'container',
    layout: '',
    columnCount: 12,
    minColumnWidth: 65,
    columnFlow: 'rows',
    components: [
      { id: 'proven', type: 'text', column: 8, columnSpan: 4, columnRow: 1, properties: { visibleWhen: String(executed) } },
      { id: 'unproven', type: 'text', column: 8, columnSpan: 4, columnRow: 1, properties: { visibleWhen: String(!executed) } }
    ]
  });
  try {
    const r = render(<ColumnsContainer {...props} container={container(false) as any} />);
    expect(r.queryByText('unproven')).not.toBeNull();
    expect(r.queryByText('proven')).toBeNull();
    r.rerender(<ColumnsContainer {...props} container={container(true) as any} />);
    expect(r.queryByText('unproven')).toBeNull();
    expect(r.queryByText('proven')).not.toBeNull();
    r.rerender(<ColumnsContainer {...props} container={container(false) as any} />);
    expect(r.queryByText('unproven')).not.toBeNull();
    expect(r.queryByText('proven')).toBeNull();
    expect(errors.mock.calls.some(call => String(call[0]).includes('same key'))).toBe(false);
  } finally {
    errors.mockRestore();
  }
});

test('a lone primary region keeps the full grid when widgets reach past the split, and still stretches when they do not', () => {
  const r = render(
    <ColumnsContainer
      {...props}
      container={{
        id: 'head',
        type: 'container',
        layout: '',
        columnCount: 12,
        minColumnWidth: 65,
        columnFlow: 'regions',
        contextColumn: 8,
        components: [
          { id: 'decide', type: 'text', column: 0, columnSpan: 3, columnRow: 2 },
          { id: 'work', type: 'text', column: 3, columnSpan: 9, columnRow: 2 }
        ]
      }}
    />
  );
  const work = r.container.querySelector('[data-component-id="work"]') as HTMLElement;
  expect(work.style.gridColumn).toBe('4 / span 9');
  expect(work.parentElement!.style.gridTemplateColumns).toBe('repeat(12, minmax(0,1fr))');
  const s = render(
    <ColumnsContainer
      {...props}
      container={{
        id: 'body',
        type: 'container',
        layout: '',
        columnCount: 12,
        minColumnWidth: 65,
        columnFlow: 'regions',
        contextColumn: 8,
        components: [{ id: 'facts', type: 'text', column: 0, columnSpan: 8, columnRow: 0 }]
      }}
    />
  );
  const facts = s.container.querySelector('[data-component-id="facts"]') as HTMLElement;
  expect(facts.style.gridColumn).toBe('1 / span 8');
  expect(facts.parentElement!.style.gridTemplateColumns).toBe('repeat(8, minmax(0,1fr))');
});
