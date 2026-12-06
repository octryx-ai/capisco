import { describe, it, expect } from 'vitest';
import { familyOf, schemaGraph } from '../schemaGraph';
import { conceptRows, freeCode, withSynonym } from '../conceptTree';
import { emptyModel } from '../ontologyDraft';

const type = (key: string, status: any = 'ACCEPTED') => ({ key, name: key, plural: key, icon: 'box', keyColumn: 'id', titleColumn: 'id', properties: [], status });

describe('schema graph and concept helpers', () => {
  it('draws is-a links apart from relations and colours a family alike', () => {
    const model = { ...emptyModel(), objectTypes: [type('asset'), type('machine'), type('old', 'REJECTED')],
      specializations: [{ subType: 'machine', superType: 'asset', status: 'ACCEPTED' as const, key: 'm' }],
      relations: [{ key: 'r', sourceType: 'machine', targetType: 'asset', sourceColumn: 'a', targetColumn: 'id', cardinality: 'MANY_TO_ONE' as const,
        forwardName: 'Part of', backwardName: 'Parts', status: 'SUGGESTED' as const }] };
    const graph = schemaGraph(model, () => '');
    expect(graph.nodes.map(n => n.id)).toEqual(['asset', 'machine']);
    expect(graph.edges.map(e => `${e.kind}:${e.faded ? 'faded' : 'solid'}`)).toEqual(['relation:faded', 'isa:solid']);
    expect(familyOf(model, 'machine')).toBe('asset');
  });

  it('orders concepts as a tree and adds synonyms and codes once', () => {
    const taxonomy = { name: 'T', status: 'ACCEPTED' as const, concepts: [
      { code: 'b', label: 'B', altLabels: [], parent: 'a' }, { code: 'a', label: 'A', altLabels: [], parent: null }] };
    expect(conceptRows(taxonomy.concepts).map(r => `${r.concept.code}${r.depth}`)).toEqual(['a0', 'b1']);
    const once = withSynonym(taxonomy, 'a', 'Alpha');
    expect(withSynonym(once, 'a', 'Alpha').concepts[1].altLabels).toEqual(['Alpha']);
    expect(freeCode(taxonomy, 'A')).toBe('a-2');
  });
});
