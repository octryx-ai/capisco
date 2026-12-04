import { describe, expect, it } from 'vitest';
import { asData, queryOf, tileLabel, tiles } from '../staticCheck/layoutTiles';

describe('static check layout reading', () => {
  it('reads a field given as object or as JSON text, and nothing else', () => {
    expect(asData({ a: 1 })).toEqual({ a: 1 });
    expect(asData(' [1,2] ')).toEqual([1, 2]);
    expect(asData('plain text')).toBeNull();
    expect(asData('{broken')).toBeNull();
  });

  it('finds tiles nested to any depth, with their path as fallback id', () => {
    const found = tiles({
      containers: [{ id: 'c1', components: [
        { type: 'html', properties: {} },
        { id: 'inner', type: 'tabs', properties: { tabs: [{ id: 'deep', type: 'chart', properties: {} }] } }
      ] }]
    });
    expect(found.map(t => t.id)).toEqual(['containers[0].components[0]', 'inner', 'deep']);
    expect(tileLabel(found[1])).toBe('inner');
  });

  it('takes a named page query before the own SQL, and the own SQL only with a data source', () => {
    const [tile] = tiles({ containers: [{ id: 'g', type: 'aggrid', dataset: '7', properties: { queryName: 'n', query: 'SELECT 1' } }] });
    expect(queryOf(tile, new Map([['n', 'SELECT 2']]))).toBe('SELECT 2');
    expect(queryOf(tile, new Map())).toBe('SELECT 1');
    const [bare] = tiles({ containers: [{ id: 'g', type: 'aggrid', properties: { query: 'SELECT 1' } }] });
    expect(queryOf(bare, new Map())).toBeUndefined();
  });
});
