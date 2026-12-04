import { buildStatement, deriveTriggers, PageQueryDef } from '../pageQuerySlice';

const def = (over: Partial<PageQueryDef>): PageQueryDef => ({
  name: 'q', datasetId: 1, sql: '', ...over
});

describe('statement per query kind', () => {
  it('leaves SQL unchanged', () => {
    const sql = 'SELECT * FROM tickets WHERE id = 5';
    expect(buildStatement(def({ sql }), sql)).toBe(sql);
    // a missing kind is treated as SQL
    expect(buildStatement(def({ kind: undefined, sql }), sql)).toBe(sql);
  });

  it('wraps Cypher in the AGE call', () => {
    const cypher = 'MATCH (a)-[:ZAHLT]->(b) RETURN a, b';
    const out = buildStatement(
      def({ kind: 'cypher', graphName: 'network', returnColumns: 'a agtype, b agtype' }),
      cypher
    );
    expect(out).toBe("SELECT * FROM cypher('network', $$ MATCH (a)-[:ZAHLT]->(b) RETURN a, b $$) AS (a agtype, b agtype)");
  });

  it('uses v agtype as the default column', () => {
    const out = buildStatement(def({ kind: 'cypher', graphName: 'g' }), 'MATCH (n) RETURN n');
    expect(out).toContain('AS (v agtype)');
  });

  it('removes a trailing semicolon from the Cypher query', () => {
    const out = buildStatement(def({ kind: 'cypher', graphName: 'g' }), 'MATCH (n) RETURN n;');
    expect(out).toContain('RETURN n $$)');
    expect(out).not.toContain('n; $$');
  });

  describe('rejects injection', () => {
    it.each([
      'network\'); DROP TABLE users; --',
      'network graph',
      '1graph',
      ''
    ])('ungueltiger Graphname: %s', (graph) => {
      expect(() => buildStatement(def({ kind: 'cypher', graphName: graph }), 'MATCH (n) RETURN n'))
        .toThrow(/Invalid graph name/);
    });

    it('rejects a Cypher query containing the $$ terminator', () => {
      expect(() => buildStatement(
        def({ kind: 'cypher', graphName: 'g' }),
        'MATCH (n) RETURN n $$) AS (x agtype); DROP TABLE t; --'
      )).toThrow(/must not contain the sequence \$\$/);
    });

    it('rejects an invalid column list', () => {
      expect(() => buildStatement(
        def({ kind: 'cypher', graphName: 'g', returnColumns: 'a agtype) ; DROP TABLE t --' }),
        'MATCH (n) RETURN n'
      )).toThrow(/Invalid column list/);
    });
  });
});

describe('derives triggers from placeholders', () => {
  it('recognises filters, parameters, inputs and row fields', () => {
    expect(deriveTriggers("WHERE a = '${filter.status}'")).toEqual(['filters']);
    expect(deriveTriggers("WHERE a = '${param.id}'")).toEqual(['params']);
    expect(deriveTriggers("WHERE a = '${input.threshold}'")).toEqual(['params']);
    expect(deriveTriggers("WHERE a = '${eventid}'")).toEqual(['selection']);
  });

  it('collects several triggers without duplicates', () => {
    const t = deriveTriggers("WHERE a = '${filter.x}' AND b = '${filter.y}' AND c = '${eventid}'");
    expect(t.sort()).toEqual(['filters', 'selection']);
  });

  it('translations and the signed-in user are not row fields: no selection trigger', () => {
    // Live: every query with a translated text reran on each row click - the
    // grid's own list included, whose fresh rows then cleared the selection.
    expect(deriveTriggers("SELECT '${t:query.project.similar.reason}' AS reason FROM s")).toEqual([]);
    expect(deriveTriggers("WHERE owner = '${user.username}' AND lang = '${user.language}' AND t = '${user.tenant.id}'")).toEqual([]);
    expect(deriveTriggers("SELECT '${t:a.b}' FROM s WHERE g = '${param.project_group_id}'")).toEqual(['params']);
    expect(deriveTriggers("SELECT '${t:a.b}' FROM s WHERE similar_group = '${similar_group}'")).toEqual(['selection']);
  });

  it('without placeholders there is no trigger', () => {
    expect(deriveTriggers('SELECT 1')).toEqual([]);
    expect(deriveTriggers('')).toEqual([]);
  });
});
