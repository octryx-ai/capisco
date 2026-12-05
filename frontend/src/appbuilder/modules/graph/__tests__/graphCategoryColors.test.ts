/**
 * Node types and edge values were coloured independently, so one category was two colours. An edge value named like a
 * node type now takes the node colour unless the edge colours name it, and nodeColors colours node types inline.
 */
import { edgeColorsWithCategories } from '../graphCategoryColors';
import { edgeColor } from '../graphVisuals';

const nodeColor = (category: string) => ({ Review: '#2f736d', Archive: '#8a6725', Hold: '#70478c' })[category] || '#475569';
const edge = (value: string) => ({ id: 'e', source: 'a', target: 'b', data: {}, colorValues: [value] }) as any;

test('an edge value that is a node type takes the node colour', () => {
  const colors = edgeColorsWithCategories({}, [], ['Review', 'Archive'], nodeColor);
  expect(edgeColor(edge('review'), colors, [], [])).toBe('#2f736d');
  expect(edgeColor(edge('Archive'), colors, [], [])).toBe('#8a6725');
  expect(edgeColor(edge('other'), colors, [], [])).toBeUndefined();
});

test('the edge colours and the edge reference list still win', () => {
  const items = [{ sourceValue: 'Hold', backgroundColor: '#c62828', isActive: true }] as any;
  const colors = edgeColorsWithCategories({ review: '#2e7d32' }, items, ['Review', 'Hold'], nodeColor);
  expect(edgeColor(edge('Review'), colors, ['review'], items)).toBe('#2e7d32');
  expect(edgeColor(edge('Hold'), colors, ['review'], items)).toBe('#c62828');
});

test('nodeColors colours a node type inline, and its edges follow', async () => {
  const { renderHook } = await import('@testing-library/react');
  const { useGraphAppearance } = await import('../useGraphAppearance');
  const { getVizTheme } = await import('../../../viz/theme');
  const graph = {
    nodes: [
      { id: 'a', label: 'a', group: 'Review', degree: 1, data: {} },
      { id: 'b', label: 'b', group: 'Archive', degree: 1, data: {} }
    ],
    edges: [{ id: 'e', source: 'a', target: 'b', data: {}, colorValues: ['review'] }]
  } as any;
  const { result } = renderHook(() =>
    useGraphAppearance({
      graph,
      groupReferences: [],
      props: { nodeColors: '{"Review":"#2f736d"}', edgeColorField: 'kind' },
      theme: getVizTheme('light'),
      preset: 'classic',
      iconItems: [],
      typeLabel: (g: string) => g,
      t: ((k: string, o?: any) => o?.defaultValue || k) as any,
      layoutName: 'cose',
      viewer: { nodeScale: 1, layout: 'cose', curve: 'straight', nodeLabels: true, edgeLabels: false } as any,
      focus: new Set<string>(),
      iconSet: 'builtin' as any,
      edgeColorItems: [],
      iconVersion: 0
    })
  );
  expect(result.current.groupColor('Review')).toBe('#2f736d');
  expect(result.current.looks.nodes.get('a')?.data.color).toBe('#2f736d');
  expect(result.current.looks.edges.get('e')?.data.color).toBe('#2f736d');
});
