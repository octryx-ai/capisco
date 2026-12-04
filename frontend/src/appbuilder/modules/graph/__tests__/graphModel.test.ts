/**
 * Tests against the REAL response shapes of the dataset API with an Apache AGE
 * installation (captured on 2026-07-30 against apache/age, PostgreSQL 18.1).
 * The API returns agtype columns as a Jackson-serialised PGobject:
 *   {"type":"agtype","value":"\"user_100\"","null":false}
 * or, for nodes/edges, with a ::vertex/::edge suffix in the value string.
 */
import { buildGraphFromAgtype, buildGraphFromEdgeList } from '../graphModel';

const ag = (value: string) => ({ type: 'agtype', value, null: false });
const agNull = () => ({ type: 'agtype', value: null, null: true });

describe('agtype through the dataset API (PGobject wrapper)', () => {
  test('edge list from scalar agtype columns (RETURN a.id, b.id, e.hours)', () => {
    const rows = [
      { source: ag('"user_100"'), target: ag('"proj_a"'), weight: ag('120') },
      { source: ag('"user_200"'), target: ag('"proj_a"'), weight: ag('80') },
      { source: ag('"user_300"'), target: ag('"proj_b"'), weight: ag('990') }
    ];
    const g = buildGraphFromEdgeList(rows, {
      sourceField: 'source',
      targetField: 'target',
      weightField: 'weight'
    });
    expect(g.nodes.map((n) => n.id).sort()).toEqual([
      'proj_a', 'proj_b', 'user_100', 'user_200', 'user_300'
    ]);
    expect(g.edges).toHaveLength(3);
    const e = g.edges.find((x) => x.source === 'user_300');
    expect(e?.target).toBe('proj_b');
    expect(e?.weight).toBe(990);
  });

  test('vertex/edge return (RETURN a, e, b) with ::vertex/::edge suffix', () => {
    const rows = [
      {
        a: ag('{"id": 844424930131969, "label": "Person", "properties": {"id": "user_100"}}::vertex'),
        e: ag('{"id": 1407374883553281, "label": "WORKS_ON", "end_id": 1125899906842625, "start_id": 844424930131969, "properties": {"hours": 120}}::edge'),
        b: ag('{"id": 1125899906842625, "label": "Project", "properties": {"id": "proj_a"}}::vertex')
      }
    ];
    const g = buildGraphFromAgtype(rows);
    expect(g.nodes).toHaveLength(2);
    expect(g.edges).toHaveLength(1);
    const person = g.nodes.find((n) => n.group === 'Person');
    expect(person?.id).toBe('844424930131969');
    const edge = g.edges[0];
    expect(edge.source).toBe('844424930131969');
    expect(edge.target).toBe('1125899906842625');
    // The weight follows the properties.weight convention; other properties
    // end up in data
    expect(edge.weight).toBe(1);
    expect(edge.data.hours).toBe(120);
  });

  test('edge weight from properties.weight in agtype mode', () => {
    const rows = [
      {
        e: ag('{"id": 1, "label": "WORKS_ON", "end_id": 20, "start_id": 10, "properties": {"weight": 7}}::edge')
      }
    ];
    const g = buildGraphFromAgtype(rows);
    expect(g.edges[0].weight).toBe(7);
  });

  test('a null agtype (OPTIONAL MATCH without a hit) is ignored instead of "[object Object]"', () => {
    const rows = [
      { source: ag('"user_100"'), target: agNull(), weight: agNull() },
      { source: ag('"user_100"'), target: ag('"proj_a"'), weight: ag('5') }
    ];
    const g = buildGraphFromEdgeList(rows, {
      sourceField: 'source',
      targetField: 'target',
      weightField: 'weight'
    });
    // A row with a null target contributes no edge
    expect(g.edges).toHaveLength(1);
    expect(g.nodes.map((n) => n.id).sort()).toEqual(['proj_a', 'user_100']);
  });

  test('ordinary SQL rows (strings, numbers) stay unchanged', () => {
    const rows = [
      { from: 'A', to: 'B', w: 2 },
      { from: 'A', to: 'B', w: 3 }
    ];
    const g = buildGraphFromEdgeList(rows, { sourceField: 'from', targetField: 'to', weightField: 'w' });
    expect(g.nodes).toHaveLength(2);
    expect(g.edges).toHaveLength(1);
    expect(g.edges[0].weight).toBe(5);
  });
});

describe('one edge per row', () => {
  test('parallel edges keep each row and its own data', () => {
    const rows = [{a:'supplier',b:'warehouse',label:'delivery',ref:'p1',w:2}, {a:'supplier',b:'warehouse',label:'return',ref:'p2',w:3}];
    const graph = buildGraphFromEdgeList(rows,{sourceField:'a',targetField:'b',edgeLabelField:'label',weightField:'w',edgeMode:'evidence'});
    expect(graph.edges.map(e => e.data.ref)).toEqual(['p1','p2']);
    expect(graph.edges.map(e => e.weight)).toEqual([2,3]);
    expect(new Set(graph.edges.map(e=>e.id)).size).toBe(2);
  });
  test('pair identifiers cannot collide through delimiter characters', () => {
    const graph=buildGraphFromEdgeList([{a:'x->y',b:'z'},{a:'x',b:'y->z'}],{sourceField:'a',targetField:'b'});
    expect(graph.edges).toHaveLength(2);
  });
  test('capped per-row edges keep their incomplete flag', () => {
    const graph=buildGraphFromEdgeList([{a:'a',b:'b',ref:1},{a:'a',b:'c',ref:2}],{sourceField:'a',targetField:'b',edgeMode:'evidence',maxNodes:2});
    expect(graph.truncated).toBe(true);
    expect(graph.totalEdges).toBe(2);
    expect(graph.edges).toHaveLength(1);
  });
});
