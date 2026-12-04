import { describe, it, expect } from 'vitest';
import { checkStatic } from '../pageCheckStatic';
import { page, rules } from './pageCheckStaticFixtures';

describe('field mapping missing', () => {
  /** A chart tile with its own data source and its own query. */
  const chartTile = (kindName: string, props: Record<string, unknown> = {}) => ({
    id: `demo-${kindName}`,
    type: kindName,
    content: `Tile ${kindName}`,
    dataset: '7',
    properties: { query: 'SELECT category, status, total FROM report', ...props }
  });

  const fields = (layout: unknown): string[] =>
    checkStatic(layout).filter(f => f.rule === 'fieldMappingMissing')
      .map(f => String(f.values.fields ?? f.values.field));

  it("reports a flow diagram's defaults that are not columns of the query", () => {
    const findings = checkStatic(page(chartTile('sankey')));
    const finding = findings.find(f => f.rule === 'fieldMappingMissing');
    expect(finding?.severity).toBe('error');
    expect(finding?.text).toBe('pageCheck.static.fieldNotInQuery');
    // The message names the field names - otherwise the author hunts for them.
    expect(finding?.values.fields).toBe('source, target, amount');
  });

  it('stays silent when the mapping points at columns of the query', () => {
    expect(rules(page(chartTile('sankey', {
      sourceField: 'category', targetField: 'status', valueField: 'total'
    })))).not.toContain('fieldMappingMissing');
  });

  it('compares field name and column case-insensitively', () => {
    // SQL does not distinguish here - a message would be wrong.
    expect(rules(page({
      id: 'k', type: 'sankey', content: 'Flow', dataset: '7',
      properties: {
        query: 'SELECT SOURCE, TARGET, AMOUNT FROM edges',
        sourceField: 'source', targetField: 'target', valueField: 'amount'
      }
    }))).not.toContain('fieldMappingMissing');
  });

  it('reports source = target - every row would be a self-reference', () => {
    const findings = checkStatic(page(chartTile('sankey', {
      sourceField: 'category', targetField: 'category', valueField: 'total'
    })));
    const finding = findings.find(f => f.rule === 'fieldMappingMissing');
    expect(finding?.text).toBe('pageCheck.static.fieldSourceEqualsTarget');
    expect(finding?.values.field).toBe('category');
  });

  it('stays silent on the chord diagram with source = target - it draws self-references', () => {
    // Only the flow diagram skips them; treating both the same reports an
    // error the author's tile does not have.
    expect(rules(page(chartTile('chord', {
      sourceField: 'category', targetField: 'category', valueField: 'total'
    })))).not.toContain('fieldMappingMissing');
  });

  it('reports a tile whose required fields are not set at all', () => {
    const findings = checkStatic(page(chartTile('funnel', { labelField: '', valueField: '' })));
    const finding = findings.find(f => f.rule === 'fieldMappingMissing');
    expect(finding?.text).toBe('pageCheck.static.fieldNotSet');
    expect(finding?.values.fields).toBe('labelField, valueField');
  });

  it('names only the one missing field when the other is present', () => {
    expect(fields(page(chartTile('funnel', { labelField: 'total', valueField: '' }))))
      .toEqual(['valueField']);
  });

  // Two constructions, one suffices: overlooking that reports the other one as
  // missing for EVERY configuration.
  it('stays silent on a tile with two constructions when one is complete', () => {
    expect(rules(page(chartTile('roc', { labelField: 'category', scoreField: 'total' }))))
      .not.toContain('fieldMappingMissing');
    expect(rules(page(chartTile('roc', { fprField: 'category', tprField: 'total' }))))
      .not.toContain('fieldMappingMissing');
  });

  it('names the closer of two constructions', () => {
    // A half-filled raw-data route: the message must not list the four columns
    // of the other construction.
    expect(fields(page(chartTile('confusion', { labelField: 'category' })))).toEqual(['scoreField']);
  });

  it("stays silent when the query's select list cannot be read", () => {
    // `SELECT *` - which columns arrive is not in the layout. Making a finding
    // out of a list that was not read would be guessing.
    expect(rules(page({
      id: 'k', type: 'sankey', content: 'Flow', dataset: '7',
      properties: { query: 'SELECT * FROM edges' }
    }))).not.toContain('fieldMappingMissing');
  });

  it('reads the columns from a named page query too', () => {
    const layout = {
      version: '1.0',
      queries: [{ name: 'report', datasetId: '7', sql: 'SELECT category, total FROM stat' }],
      containers: [{
        id: 'c1', type: 'container', components: [
          { id: 'k', type: 'treemap', content: 'Tree', properties: { queryName: 'report' } }
        ]
      }]
    };
    // This query does not return the defaults "name" and "value".
    expect(fields(layout)).toEqual(['name, value']);
  });

  it('reports from a field list only the names that are missing', () => {
    expect(fields(page(chartTile('radar', { axisField: 'category', valueFields: 'total, revenue' }))))
      .toEqual(['revenue']);
  });

  it('stays silent when the tile has its data configured outright', () => {
    // The funnel takes its stages from the properties; it then needs neither
    // label nor value field.
    expect(rules(page(chartTile('funnel', { stages: '[{"label":"Received","value":100}]' }))))
      .not.toContain('fieldMappingMissing');
    expect(rules(page(chartTile('funnel')))).toContain('fieldMappingMissing');
  });

  it('stays silent on the relationship view that evaluates a graph response', () => {
    expect(rules(page(chartTile('graph', { format: 'agtype' }))))
      .not.toContain('fieldMappingMissing');
    expect(rules(page(chartTile('graph', { format: 'edges' }))))
      .toContain('fieldMappingMissing');
  });

  it('reports a tile without a query only once - not additionally here', () => {
    const findings = checkStatic(page({ id: 'k', type: 'sankey', content: 'Flow', properties: {} }));
    expect(findings.map(f => f.rule)).toContain('tileWithoutQuery');
    expect(findings.map(f => f.rule)).not.toContain('fieldMappingMissing');
  });

  // The counter-check to the whole rule: modules that carry on without a
  // mapping must not be reported. Otherwise it would fire on every page.
  it.each([
    ['chart', { xField: 'doesNotExist', yFields: 'alsoMissing' }],
    ['timeline', { timeField: 'doesNotExist' }],
    ['pivot', { rows: 'doesNotExist', measures: '[{"field":"total","agg":"sum"}]' }],
    ['aggrid', { columnConfigs: '{"doesNotExist":{"title":"X"}}' }]
  ])('stays silent on %s - a missing mapping there does not prove an empty tile', (kindName, props) => {
    expect(rules(page(chartTile(kindName, props)))).not.toContain('fieldMappingMissing');
  });
});
