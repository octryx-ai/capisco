import { graphLegendEntries } from '../graphFrameContent';
import { edgeColorsWithCategories, inheritedTypeOf } from '../graphCategoryColors';
import type { GraphEdge } from '../graphModel';

const colorOf = (g: string) => ({ site: '#7b3fb0', line: '#2563eb' })[g] || '#888888';

describe('graph legend with edges that inherit node colours', () => {
  const groups = ['line', 'site'];
  const edgeColors = edgeColorsWithCategories({ late: '#dd3333' }, [], groups, colorOf);
  const edges = [
    { id: 'a', source: 's', target: 'l', data: {}, colorValues: ['site'] },
    { id: 'b', source: 'l', target: 'm', data: {}, colorValues: ['late'] }
  ] as GraphEdge[];

  it('lists a node type once, and edge values with their own colour', () => {
    const entries = graphLegendEntries({
      groups, groupColor: colorOf, groupReferences: [], t: ((k: string, o?: any) => o?.defaultValue ?? k) as any,
      edgeColorField: 'kind', edges, edgeColors, edgeOrder: [], edgeColorItems: [], preset: 'classic', theme: { mode: 'light' },
      typeCounts: new Map([['line', 1], ['site', 1]])
    });
    expect(entries.map(e => e.label)).toEqual(['line', 'site', 'late']);
  });

  it('an edge value coloured on its own stays an outcome', () => {
    expect(inheritedTypeOf('Site', groups, '#7b3fb0', colorOf)).toBe('site');
    expect(inheritedTypeOf('site', groups, '#000000', colorOf)).toBeNull();
    expect(inheritedTypeOf('late', groups, '#dd3333', colorOf)).toBeNull();
  });
});
