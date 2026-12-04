import { describe, expect, it } from 'vitest';
import type { Container } from '../../../types';
import { cloneContainerData, insertComponentClone } from '../pagecanvas/canvasCloning';
import { applyComponentChanges } from '../pagecanvas/componentChanges';
import { computeTidyLayoutChanges } from '../pagecanvas/tidyLayout';
import { moveComponentBetweenContainers } from '../pagecanvas/canvasDropModel';

const container = (id: string, components: any[], extra: Partial<Container> = {}): Container =>
  ({ id, type: 'container', components, ...extra } as Container);

describe('canvasCloning', () => {
  it('clones a container with fresh ids and remaps grid layout entries', () => {
    const source = container('c1', [{ id: 'w1', type: 'text' }], {
      gridLayout: { layouts: { lg: [{ i: 'w1', x: 0, y: 0, w: 1, h: 1 }] } } as any
    });
    const clone = cloneContainerData(source);
    expect(clone.id).not.toBe('c1');
    expect(clone.components[0].id).not.toBe('w1');
    expect(clone.gridLayout!.layouts!.lg[0].i).toBe(clone.components[0].id);
  });

  it('inserts a component clone right after its source', () => {
    const source = container('c1', [{ id: 'a', type: 't' }, { id: 'b', type: 't' }]);
    const next = insertComponentClone(source, 'a', { id: 'a2', type: 't' } as any);
    expect(next.components.map(c => c.id)).toEqual(['a', 'a2', 'b']);
  });
});

describe('tidyLayout', () => {
  it('packs tiles into snapped rows in reading order', () => {
    const target = container('c1', [
      { id: 'a', type: 't', gridX: 0, gridY: 0, gridWidth: 100, gridHeight: 50 },
      { id: 'b', type: 't', gridX: 300, gridY: 5, gridWidth: 100, gridHeight: 50 }
    ], { snapSize: 10 } as any);
    const changes = computeTidyLayoutChanges(target);
    expect(changes).toEqual([
      { componentId: 'a', containerId: 'c1', updates: { gridX: 0, gridY: 0 } },
      { componentId: 'b', containerId: 'c1', updates: { gridX: 110, gridY: 0 } }
    ]);
    const applied = applyComponentChanges([target], changes);
    expect(applied[0].components[1]).toMatchObject({ gridX: 110, gridY: 0 });
  });
});

describe('canvasDropModel', () => {
  it('moves a component into a section tab of another container', () => {
    const containers = [
      container('from', [{ id: 'a', type: 't', properties: {} }]),
      container('to', [])
    ];
    const moved = moveComponentBetweenContainers(containers, 'a', 'from', 'to', 'tab-1')!;
    expect(moved[0].components).toHaveLength(0);
    expect(moved[1].components[0].properties).toEqual({ sectionTab: 'tab-1' });
    expect(moveComponentBetweenContainers(containers, 'missing', 'from', 'to')).toBeNull();
  });
});
