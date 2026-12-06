import { describe, it, expect } from 'vitest';
import { expand } from '../explorerGraph';

const info = (key: string, name: string, icon = 'box', abstractType = false) => ({ key, name, plural: `${name}s`, icon, abstractType });

describe('explorer graph', () => {
  it('names an object reached through an abstract type after its own type', () => {
    const graph = { nodes: [{ id: 'depot:1', type: info('depot', 'Depot'), objectId: '1', title: 'North', properties: [] }], edges: [] };
    const found = {
      relation: 'fleet_depot', name: 'Fleets', direction: 'backward', type: info('fleet', 'Fleet', 'box', true), more: false,
      unavailable: false, total: 2, columns: [],
      items: [{ type: 'fleet_van', id: '101', title: 'Van 1', properties: [] }, { type: 'fleet_trailer', id: '201', title: 'Trailer 1', properties: [] }]
    };
    const out = expand(graph, 'depot:1', found, 10, { fleet_van: info('fleet_van', 'Fleet van', 'truck') });
    expect(out.nodes[1].type).toMatchObject({ key: 'fleet_van', name: 'Fleet van', icon: 'truck' });
    expect(out.nodes[2].type).toMatchObject({ key: 'fleet_trailer', name: 'Fleet' }, 'an unknown type keeps the relation\'s');
  });
});
