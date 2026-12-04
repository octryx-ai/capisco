import { describe, it, expect } from 'vitest';
import {
  collectQueries,
  checkSql,
  checkInSequence,
  countResults,
  type FoundQuery
} from '../pageCheck';

/**
 * What is checked is the PLATFORM, not the content of any installation: the
 * layout below is invented. The heart of stage 0 is the collecting - a missed
 * place means the check reports green where it checked nothing.
 */

/** A layout with queries in ALL the places the runtime sends off. */
const LAYOUT = {
  version: '1.0',
  queries: [
    // 1. named page query
    { name: 'tickets', datasetId: '7', sql: 'SELECT id FROM tickets WHERE m = ${param.tenant}' },
    // 2. the same place, but the Cypher variant
    {
      name: 'links',
      datasetId: '7',
      kind: 'cypher',
      graphName: 'link_graph',
      returnColumns: 'source agtype, target agtype',
      sql: 'MATCH (a)-[:LINKS_TO]->(b) RETURN a, b'
    },
    // A named query WITHOUT SQL is not a finding.
    { name: 'empty', datasetId: '7', sql: '   ' }
  ],
  containers: [
    {
      id: 'c1',
      type: 'container',
      components: [
        // 3. properties.query, data source on the component
        {
          id: 'grid',
          type: 'aggrid',
          dataset: '8',
          properties: { query: 'SELECT * FROM orders WHERE id = ${order_id}' }
        },
        // 4. properties.detailQuery, data source under properties
        {
          id: 'detail',
          type: 'contentviewtable',
          properties: {
            dataset: '9',
            detailQuery: "SELECT * FROM products WHERE sku = '${param.product}'"
          }
        },
        // 5. properties.optionsQuery with real SQL
        {
          id: 'selection',
          type: 'select',
          dataset: '8',
          properties: { optionsQuery: 'SELECT code, name FROM countries' }
        },
        // A tile WITHOUT a query must not count as a finding.
        {
          id: 'heading',
          type: 'text',
          properties: { content: 'Tickets', queryName: 'tickets', label: 'Select' }
        },
        // An optionsQuery that only carries the NAME of a page query is not a
        // query of its own - it already sits in queries[].
        {
          id: 'selection2',
          type: 'multiselect',
          dataset: '8',
          properties: { optionsQuery: 'tickets' }
        }
      ]
    }
  ]
};

describe('collectQueries', () => {
  const found = collectQueries(LAYOUT);

  it('finds each of the five places exactly once', () => {
    expect(found).toHaveLength(5);
    expect(found.map(a => a.location).sort()).toEqual(
      ['detailQuery', 'optionsQuery', 'query', 'pageQuery', 'pageQuery'].sort()
    );
  });

  it('recognises the Cypher variant of the named queries', () => {
    const graph = found.find(a => a.label.startsWith('links'));
    expect(graph?.kind).toBe('cypher');
    expect(graph?.graphName).toBe('link_graph');
    expect(graph?.returnColumns).toBe('source agtype, target agtype');
  });

  it('does not count a tile without a query as a finding', () => {
    expect(found.some(a => a.componentId === 'heading')).toBe(false);
  });

  it('does not take a reference to a named query for a query of its own', () => {
    expect(found.some(a => a.componentId === 'selection2')).toBe(false);
  });

  it('skips a named query without SQL', () => {
    expect(found.some(a => a.label.startsWith('empty'))).toBe(false);
  });

  it('reads the data source in BOTH spellings', () => {
    // component.dataset (charts, grids) and properties.dataset
    // (contentviewtable, comment, html) - both are real at runtime.
    expect(found.find(a => a.componentId === 'grid')?.datasetId).toBe('8');
    expect(found.find(a => a.componentId === 'detail')?.datasetId).toBe('9');
  });

  it('hands out unique keys', () => {
    const key = found.map(a => a.key);
    expect(new Set(key).size).toBe(key.length);
  });

  it('also catches a key the list of places does not know', () => {
    // The net under the structured route: if a sixth place were added
    // tomorrow, the check would otherwise report green without checking it.
    const atANewPlace = collectQueries({
      containers: [{
        id: 'c1',
        type: 'container',
        components: [{
          id: 'new',
          type: 'anything',
          dataset: '8',
          properties: { footnoteQuery: 'SELECT 1 FROM dual' }
        }]
      }]
    });
    expect(atANewPlace).toHaveLength(1);
    expect(atANewPlace[0].location).toBe('other');
    expect(atANewPlace[0].datasetId).toBe('8');
  });

  it('does not take a name under a suspicious key for SQL', () => {
    const nameOnly = collectQueries({
      containers: [{
        id: 'c1',
        type: 'container',
        components: [{ id: 'k', type: 'aggrid', dataset: '8', properties: { queryName: 'tickets' } }]
      }]
    });
    expect(nameOnly).toHaveLength(0);
  });

  it('copes with an empty or broken layout', () => {
    expect(collectQueries(null)).toEqual([]);
    expect(collectQueries({})).toEqual([]);
    expect(collectQueries({ containers: 'broken' })).toEqual([]);
  });
});

describe('checkSql', () => {
  it('leaves no placeholder behind', () => {
    for (const query of collectQueries(LAYOUT)) {
      expect(checkSql(query.rawSql)).not.toContain('${');
    }
  });

  it('substitutes SQL NULL for a page parameter instead of an empty string', () => {
    // "WHERE EVENTID = " would be a syntax error the page never has - that is
    // exactly "red for the wrong reason".
    expect(checkSql('SELECT 1 FROM t WHERE eventid = ${param.event_id}'))
      .toBe('SELECT 1 FROM t WHERE eventid = NULL');
  });

  it('substitutes NULL for a row field and a filter too', () => {
    expect(checkSql('SELECT 1 WHERE a = ${order_id} AND b = ${filter.status}'))
      .toBe('SELECT 1 WHERE a = NULL AND b = NULL');
  });

  it('leaves a quoted placeholder empty - there empty means "no filter"', () => {
    expect(checkSql("SELECT 1 WHERE NULLIF('${filter.x}','') IS NULL"))
      .toBe("SELECT 1 WHERE NULLIF('','') IS NULL");
  });

  it('knows the dollar form of the tabs tile too', () => {
    // dynamictabs substitutes $tabParam verbatim. Without that form the check
    // reports "syntax error at or near $" - an error the page never has.
    expect(checkSql('SELECT 1 FROM t WHERE id = $tabParam'))
      .toBe('SELECT 1 FROM t WHERE id = NULL');
  });

  it('does not take Postgres dollar quoting for a placeholder', () => {
    expect(checkSql('SELECT $tag$text$tag$')).toBe('SELECT $tag$text$tag$');
  });

  it('leaves a statement without placeholders alone', () => {
    expect(checkSql('SELECT 1 FROM t')).toBe('SELECT 1 FROM t');
  });
});

describe('checkInSequence', () => {
  const query = (key: string, extra: Partial<FoundQuery> = {}): FoundQuery => ({
    key,
    label: key,
    location: 'query',
    kind: 'sql',
    rawSql: 'SELECT 1',
    datasetId: '8',
    ...extra
  });

  it('runs in sequence, not in parallel', async () => {
    const run: string[] = [];
    await checkInSequence(
      [query('a'), query('b'), query('c')],
      async (a) => {
        run.push(`start ${a.key}`);
        await new Promise(r => setTimeout(r, 1));
        run.push(`end ${a.key}`);
        return { outcome: 'green' as const };
      }
    );
    expect(run).toEqual(['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
  });

  it('does not abort on an error but checks all of them', async () => {
    const results = await checkInSequence(
      [query('a'), query('b'), query('c')],
      async (a) => {
        if (a.key === 'b') throw new Error('Connection lost');
        return { outcome: 'green' as const };
      }
    );
    expect(results).toHaveLength(3);
    expect(results.map(b => b.outcome)).toEqual(['green', 'grey', 'green']);
    expect(results[1].message).toContain('Connection lost');
  });

  it('reports a query without a data source as grey and does not send it', async () => {
    let sent = 0;
    const results = await checkInSequence(
      [query('without', { datasetId: undefined })],
      async () => { sent++; return { outcome: 'green' as const }; }
    );
    expect(sent).toBe(0);
    expect(results[0].outcome).toBe('grey');
  });

  it('wraps a Cypher query in the graph call', async () => {
    let seen = '';
    await checkInSequence(
      [query('links', { kind: 'cypher', graphName: 'link_graph', rawSql: 'MATCH (a) RETURN a' })],
      async (_a, sql) => { seen = sql; return { outcome: 'green' as const }; }
    );
    expect(seen).toBe("SELECT * FROM cypher('link_graph', $$ MATCH (a) RETURN a $$) AS (v agtype)");
  });

  it('reports an invalid graph name as red, not as a crash', async () => {
    const results = await checkInSequence(
      [query('links', { kind: 'cypher', graphName: 'net work"', rawSql: 'MATCH (a) RETURN a' })],
      async () => ({ outcome: 'green' as const })
    );
    expect(results[0].outcome).toBe('red');
  });

  it('reports every result singly while the run is still going', async () => {
    const reported: number[] = [];
    await checkInSequence(
      [query('a'), query('b')],
      async () => ({ outcome: 'green' as const }),
      (_b, i) => reported.push(i)
    );
    expect(reported).toEqual([0, 1]);
  });
});

describe('countResults', () => {
  it('counts the three states separately', () => {
    const b = (outcome: 'green' | 'red' | 'grey') => ({
      query: { key: 'x', label: 'x', location: 'query' as const, kind: 'sql' as const, rawSql: '' },
      outcome
    });
    expect(countResults([b('green'), b('red'), b('red'), b('grey')])).toEqual({ green: 1, red: 2, grey: 1 });
  });
});
