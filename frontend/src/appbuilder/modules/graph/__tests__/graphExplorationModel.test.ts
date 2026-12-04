import { buildGraphFromAgtype, buildGraphFromEdgeList, limitEdges, mergeGraphs } from '../graphModel';

const rows = [
  { person: 'u1', project: 'p1', hours: 100, status: 'active', person_site: '', project_site: 'LON', starred: '0' },
  { person: 'u1', project: 'p1', hours: 66, status: 'archived', person_site: 'NYC', project_site: 'SFO', starred: '1' },
  { person: 'u2', project: 'p1', hours: 10, status: 'pending', person_site: 'TOR', project_site: '', starred: '' }
];
const config = {
  sourceField: 'person',
  targetField: 'project',
  edgeLabelField: 'hours',
  weightField: 'hours',
  edgeColorField: 'status',
  nodeAttributes: { badge: { source: 'person_site', target: 'project_site' }, highlight: { source: 'starred' } }
};

describe('node values for icons, badges and highlight', () => {
  it('collects the first non-empty value per node, reading the column of the side the node stands on', () => {
    const g = buildGraphFromEdgeList(rows, config);
    const byId = Object.fromEntries(g.nodes.map(n => [n.id, n]));
    expect(byId.u1.attrs).toEqual({ badge: 'NYC', highlight: '0' });
    expect(byId.p1.attrs).toEqual({ badge: 'LON' });
    expect(byId.u2.attrs).toEqual({ badge: 'TOR' });
    expect(byId.u1.side).toBe('source');
    expect(byId.p1.side).toBe('target');
  });

  it('AGE nodes read the attribute column from their properties', () => {
    const g = buildGraphFromAgtype([{ v: { id: 1, label: 'Person', properties: { name: 'u', site: 'nyc' } } }], 10, { badge: { source: 'site' } });
    expect(g.nodes[0].attrs).toEqual({ badge: 'nyc' });
  });
});

describe('merged edges keep what colouring and captions need', () => {
  it('collects distinct colour values and sums numeric captions in aggregate mode', () => {
    const g = buildGraphFromEdgeList(rows, config);
    const e = g.edges.find(x => x.source === 'u1')!;
    expect(e.colorValues).toEqual(['active', 'archived']);
    expect(e.labelSum).toBe(166);
    expect(e.weight).toBe(166);
  });
  it('without a colour column edges carry no colour values (old look)', () => {
    const g = buildGraphFromEdgeList(rows, { sourceField: 'person', targetField: 'project' });
    expect(g.edges.every(e => e.colorValues === undefined)).toBe(true);
  });
});

describe('max edges', () => {
  const g = buildGraphFromEdgeList(
    [
      { s: 'a', t: 'b', w: 1 },
      { s: 'a', t: 'c', w: 9 },
      { s: 'd', t: 'e', w: 5 }
    ],
    { sourceField: 's', targetField: 't', weightField: 'w' }
  );

  it('keeps the heaviest edges and the nodes they hold', () => {
    const limited = limitEdges(g, 2);
    expect(limited.edges.map(e => e.target)).toEqual(['c', 'e']);
    expect(limited.nodes.map(n => n.id).sort()).toEqual(['a', 'c', 'd', 'e']);
  });
  it('no limit or a limit above the edge count returns the same graph object (nothing redrawn)', () => {
    expect(limitEdges(g, 0)).toBe(g);
    expect(limitEdges(g, 10)).toBe(g);
  });
});

describe('expanding a node', () => {
  const base = buildGraphFromEdgeList([{ s: 'host', t: 'service' }], { sourceField: 's', targetField: 't' });

  it('adds new neighbours and edges, keeps known ones, and recounts degrees', () => {
    const extra = buildGraphFromEdgeList(
      [
        { s: 'host', t: 'service' },
        { s: 'host', t: 'service2' },
        { s: 'db', t: 'host' }
      ],
      { sourceField: 's', targetField: 't' }
    );
    const r = mergeGraphs(base, extra, 100);
    expect(r.addedNodes.sort()).toEqual(['db', 'service2']);
    expect(r.addedEdges).toHaveLength(2);
    expect(r.graph.edges).toHaveLength(3);
    expect(r.graph.nodes.find(n => n.id === 'host')!.degree).toBe(3);
    expect(r.skippedNodes).toBe(0);
  });

  it('stops at the node limit and says how many were left out; edges to left-out nodes are not drawn', () => {
    const extra = buildGraphFromEdgeList(
      ['x1', 'x2', 'x3'].map(t => ({ s: 'host', t })),
      { sourceField: 's', targetField: 't' }
    );
    const r = mergeGraphs(base, extra, 3);
    expect(r.graph.nodes).toHaveLength(3);
    expect(r.skippedNodes).toBe(2);
    expect(r.graph.edges.every(e => r.graph.nodes.some(n => n.id === e.target))).toBe(true);
    expect(r.graph.truncated).toBe(true);
  });

  it('the same edge row delivered again is not drawn twice', () => {
    const cfg = { sourceField: 's', targetField: 't', edgeMode: 'evidence' as const };
    const ev = buildGraphFromEdgeList([{ s: 'a', t: 'b', ref: 'p1' }], cfg);
    const again = buildGraphFromEdgeList(
      [
        { s: 'a', t: 'b', ref: 'p1' },
        { s: 'a', t: 'b', ref: 'p2' }
      ],
      cfg
    );
    const r = mergeGraphs(ev, again, 100);
    expect(r.graph.edges.map(e => e.data.ref)).toEqual(['p1', 'p2']);
    expect(new Set(r.graph.edges.map(e => e.id)).size).toBe(2);
  });
});
