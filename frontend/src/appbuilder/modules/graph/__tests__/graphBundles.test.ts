import { bundleGraph, bundleLabelFor, fillBundleLabel, isBundleId, parseBundleLabel, parseBundleTypes } from '../graphBundles';
import type { GraphData, GraphEdge, GraphNode } from '../graphModel';

const node = (id: string, group: string, attrs?: Record<string, string>): GraphNode => ({
  id,
  label: id.toUpperCase(),
  group,
  degree: 0,
  data: {},
  ...(attrs ? { attrs } : {})
});
const edge = (source: string, target: string, weight = 1, status?: string): GraphEdge => ({
  id: `${source}>${target}`,
  source,
  target,
  weight,
  data: { hours: weight },
  ...(status ? { colorValues: [status] } : {})
});
const graphOf = (nodes: GraphNode[], edges: GraphEdge[]): GraphData => ({ nodes, edges, totalEdges: edges.length, truncated: false });

// The focus person p0 is in team t1 with five other people; two more other people share team t1 AND project j1.
const others = ['o1', 'o2', 'o3', 'o4', 'o5'];
const base = graphOf(
  [
    node('p0', 'person'),
    node('t1', 'team'),
    node('j1', 'project'),
    ...others.map(id => node(id, 'other_person', id === 'o2' ? { highlight: 'starred' } : undefined)),
    node('o6', 'other_person'),
    node('o7', 'other_person')
  ],
  [
    edge('p0', 't1'),
    edge('p0', 'j1'),
    ...others.map((id, i) => edge(id, 't1', 10 * (i + 1), i === 1 ? 'archived' : 'active')),
    edge('o6', 't1'),
    edge('o6', 'j1'),
    edge('o7', 't1'),
    edge('o7', 'j1')
  ]
);

test('leaves of a bundled type on exactly the same neighbours become one "+N" node with summed edges', () => {
  const { graph, bundles } = bundleGraph(base, { types: ['other_person'], min: 3 });
  // o1..o5 hang on t1 only -> one bundle; o6, o7 hang on t1 + j1 -> only two, below the minimum
  expect(bundles.size).toBe(1);
  const bundle = [...bundles.values()][0];
  expect(bundle.members.map(m => m.id)).toEqual(others);
  const drawn = graph.nodes.map(n => n.id);
  others.forEach(id => expect(drawn).not.toContain(id));
  expect(drawn).toEqual(expect.arrayContaining(['p0', 't1', 'j1', 'o6', 'o7', bundle.id]));
  const bundleNode = graph.nodes.find(n => n.id === bundle.id)!;
  expect(bundleNode.bundle).toEqual({ count: 5, members: others, labels: ['O1', 'O2', 'O3', 'O4', 'O5'] });
  // a member with a highlight lends it to the bundle
  expect(bundleNode.attrs?.highlight).toBe('starred');
  // one edge bundle -> t1, weights summed, outcomes collected, counted
  const merged = graph.edges.filter(e => e.source === bundle.id || e.target === bundle.id);
  expect(merged).toHaveLength(1);
  expect(merged[0]).toMatchObject({ source: bundle.id, target: 't1', weight: 150 });
  expect(merged[0].colorValues).toEqual(['active', 'archived']);
  expect(merged[0].data.bundledEdges).toBe(5);
  // degrees follow the new edges
  expect(graph.nodes.find(n => n.id === 't1')!.degree).toBe(4);
});

test('the bundle id depends only on type and neighbours; an opened bundle stays open, the focus node is never bundled', () => {
  const first = [...bundleGraph(base, { types: ['other_person'] }).bundles.keys()][0];
  const again = [...bundleGraph({ ...base, nodes: [...base.nodes].reverse() }, { types: ['other_person'] }).bundles.keys()][0];
  expect(isBundleId(first)).toBe(true);
  expect(again).toBe(first);
  const opened = bundleGraph(base, { types: ['other_person'], open: new Set([first]) });
  expect(opened.bundles.size).toBe(0);
  expect(opened.graph).toBe(base);
  // keep o1..o3 single: two are left, below the minimum
  const kept = bundleGraph(base, { types: ['other_person'], keep: new Set(['o1', 'o2', 'o3']) });
  expect(kept.bundles.size).toBe(0);
});

test('nodes linked to another candidate stay single; unlisted types and a missing config change nothing', () => {
  const chain = graphOf(
    [node('t1', 'team'), node('a', 'other_person'), node('b', 'other_person'), node('c', 'other_person'), node('d', 'other_person')],
    [edge('a', 't1'), edge('b', 't1'), edge('c', 't1'), edge('d', 't1'), edge('a', 'b')]
  );
  const { bundles } = bundleGraph(chain, { types: ['other_person'], min: 2 });
  // a and b point at each other -> stay; c and d form the bundle
  expect([...bundles.values()][0].members.map(m => m.id)).toEqual(['c', 'd']);
  expect(bundleGraph(base, { types: ['service'] }).graph).toBe(base);
  expect(bundleGraph(base, { types: [] }).graph).toBe(base);
});

test('bundleTypes reads a JSON array or a comma list', () => {
  expect(parseBundleTypes('["other_person", "project"]')).toEqual(['other_person', 'project']);
  expect(parseBundleTypes('other_person, team ,')).toEqual(['other_person', 'team']);
  expect(parseBundleTypes('[broken')).toEqual([]);
  expect(parseBundleTypes(undefined)).toEqual([]);
});

test('bundleLabel: one caption for all types or one per type (case-insensitive), count and type filled', () => {
  const all = parseBundleLabel('+{{count}} more people');
  expect(fillBundleLabel(bundleLabelFor(all, 'Other person')!, 6, 'Other person')).toBe('+6 more people');
  const per = parseBundleLabel('{"Teammate": "+{{count}} teammates", "other person": "+{{ count }} other people"}');
  expect(fillBundleLabel(bundleLabelFor(per, 'Other person')!, 2, 'Other person')).toBe('+2 other people');
  expect(bundleLabelFor(per, 'project')).toBeUndefined();
  expect(bundleLabelFor(parseBundleLabel(''), 'person')).toBeUndefined();
  expect(fillBundleLabel('{{count}} × {{type}}', 3, 'Team')).toBe('3 × Team');
});
