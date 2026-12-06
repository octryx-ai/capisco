import { describe, it, expect } from 'vitest';
import { timelineDays } from '../ObjectTimeline';
import { facetRows, typeRows } from '../treeOrder';
import { conceptParams, parseConcepts } from '../conceptFilters';
import { expand, nodeId } from '../explorer/explorerGraph';

describe('object page helpers', () => {
  it('groups the timeline by day, newest day first', () => {
    const days = timelineDays([
      { event: 'e', name: 'E', time: '2026-01-02T10:00:00', title: 'b' },
      { event: 'e', name: 'E', time: '2026-01-01T09:00:00', title: 'a' },
      { event: 'e', name: 'E', time: '2026-01-02T08:00:00', title: 'c' },
      { event: 'e', name: 'E', time: 'not a time', title: 'd' }
    ]);
    expect(days.map(d => d.day)).toEqual(['2026-01-02', '2026-01-01', '']);
    expect(days[0].entries.map(e => e.title)).toEqual(['b', 'c']);
  });

  it('orders facets and types as trees', () => {
    expect(facetRows([{ code: 'b', label: 'B', parent: 'a', count: 1, total: 1 }, { code: 'a', label: 'A', parent: null, count: 0, total: 1 }])
      .map(r => `${r.node.code}${r.depth}`)).toEqual(['a0', 'b1']);
    expect(typeRows([{ key: 'm', name: 'M', plural: 'Ms', icon: 'box', parent: 'a' }, { key: 'a', name: 'A', plural: 'As', icon: 'box' }])
      .map(r => `${r.type.key}${r.depth}`)).toEqual(['a0', 'm1']);
  });

  it('reads and writes concept filters', () => {
    expect(parseConcepts(['risk:high', 'bad', 'cls:a:b'])).toEqual({ risk: 'high', cls: 'a:b' });
    expect(conceptParams({ risk: 'high', cls: '' })).toEqual(['risk:high']);
  });

  it('adds one explorer step without duplicates and with edges in the relation direction', () => {
    const start = { nodes: [{ id: nodeId('order', '1'), type: { key: 'order', name: 'Order', plural: 'Orders', icon: 'cart' }, objectId: '1', title: 'SO-1', properties: [] }], edges: [] };
    const related = { relation: 'items', name: 'Items', direction: 'backward' as const, type: { key: 'item', name: 'Item', plural: 'Items', icon: 'box' },
      items: [1, 2, 3].map(i => ({ type: 'item', id: String(i), title: `Item ${i}`, properties: [] })), more: true, unavailable: false, total: 3, columns: [] };
    const once = expand(start, 'order:1', related, 2);
    expect(once.nodes.map(n => n.id)).toEqual(['order:1', 'item:1', 'item:2']);
    expect(once.edges[0]).toMatchObject({ source: 'item:1', target: 'order:1', label: 'Items' });
    expect(expand(once, 'order:1', related, 2).edges).toHaveLength(2);
  });
});
