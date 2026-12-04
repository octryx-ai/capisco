import { describe, expect, it } from 'vitest';
import type { Container } from '../../../types';
import {
  dropWidgetOnTab,
  dropWidgetOnWidget,
  moveWidgetToSection,
  reorderSection
} from '../outline/outlineDropMoves';

const tabs = JSON.stringify([{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]);

const sample = (): Container[] => ([
  { id: 's1', components: [{ id: 'w1', type: 'text' }, { id: 'w2', type: 'text' }] },
  {
    id: 's2',
    sectionTabs: tabs,
    components: [{ id: 'w3', type: 'text', properties: { sectionTab: 'b' } }]
  }
] as unknown as Container[]);

const ids = (c: Container) => c.components.map((w) => w.id);

describe('outlineDropMoves', () => {
  it('reorders sections and ignores unknown ids', () => {
    expect(reorderSection(sample(), 's2', 's1')?.map((c) => c.id)).toEqual(['s2', 's1']);
    expect(reorderSection(sample(), 'nope', 's1')).toBeNull();
  });

  it('appends a widget to another section', () => {
    const result = moveWidgetToSection(sample(), { kind: 'widget', containerId: 's1', componentId: 'w1' }, 's2');
    expect(result?.widgetId).toBe('w1');
    expect(ids(result!.containers[0])).toEqual(['w2']);
    expect(ids(result!.containers[1])).toEqual(['w3', 'w1']);
    expect(moveWidgetToSection(sample(), { kind: 'widget', containerId: 's1', componentId: 'x' }, 's2')).toBeNull();
  });

  it('moves a widget into a tab and sets its sectionTab', () => {
    const result = dropWidgetOnTab(sample(), { kind: 'widget', containerId: 's1', componentId: 'w2' }, 's2', 'a');
    const moved = result!.containers[1].components.find((w) => w.id === 'w2');
    expect(moved?.properties?.sectionTab).toBe('a');
    expect(ids(result!.containers[0])).toEqual(['w1']);
  });

  it('retags a widget in place when the tab belongs to the same section', () => {
    const result = dropWidgetOnTab(sample(), { kind: 'widget', containerId: 's2', componentId: 'w3' }, 's2', 'a');
    expect(result!.containers[1].components).toHaveLength(1);
    expect(result!.containers[1].components[0].properties?.sectionTab).toBe('a');
  });

  it('inserts a widget before the target and adopts the target tab', () => {
    const result = dropWidgetOnWidget(sample(), { kind: 'widget', containerId: 's1', componentId: 'w1' }, 's2', 'w3');
    expect(result?.targetTabId).toBe('b');
    expect(ids(result!.containers[1])).toEqual(['w1', 'w3']);
    expect(result!.containers[1].components[0].properties?.sectionTab).toBe('b');
  });

  it('reorders within one section', () => {
    const result = dropWidgetOnWidget(sample(), { kind: 'widget', containerId: 's1', componentId: 'w2' }, 's1', 'w1');
    expect(ids(result!.containers[0])).toEqual(['w2', 'w1']);
    expect(result?.targetTabId).toBeUndefined();
  });
});
