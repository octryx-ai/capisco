import { describe, it, expect } from 'vitest';
import { checkStatic } from '../pageCheckStatic';
import { page, rules, grid } from './pageCheckStaticFixtures';

describe('placeholder without a source', () => {
  it('reports ${filter.x} when no filter bar carries that filter', () => {
    const findings = checkStatic(page(grid({
      query: 'SELECT * FROM tickets WHERE importance >= ${filter.minImportance}'
    })));
    expect(findings.map(f => f.rule)).toContain('placeholderWithoutSource');
    expect(findings[0].severity).toBe('error');
    // The message names the placeholder - otherwise the author hunts for it.
    expect(findings[0].values.placeholder).toBe('filter.minImportance');
  });

  it('stays silent when the filter bar carries the filter', () => {
    const findings = rules(page(
      {
        id: 'filter-bar',
        type: 'filterbar',
        properties: { filters: '[{"name":"minImportance","label":"Min importance"}]' }
      },
      grid({ query: 'SELECT * FROM tickets WHERE w >= ${filter.minImportance}' })
    ));
    expect(findings).not.toContain('placeholderWithoutSource');
  });

  it('stays silent on ${param.x} - only the runtime knows the address', () => {
    expect(rules(page(grid({ query: 'SELECT * FROM t WHERE id = ${param.order_id}' }))))
      .not.toContain('placeholderWithoutSource');
  });

  it('reports ${input.x} without a matching input tile', () => {
    expect(rules(page(grid({ query: 'SELECT * FROM t WHERE n = ${input.searchfield}' }))))
      .toContain('placeholderWithoutSource');
  });

  it('stays silent when an input tile carries that name', () => {
    expect(rules(page(
      { id: 'searchfield', type: 'input', properties: {} },
      grid({ query: 'SELECT * FROM t WHERE n = ${input.searchfield}' })
    ))).not.toContain('placeholderWithoutSource');
  });

  it("recognises an input tile's state name, not only its id", () => {
    expect(rules(page(
      { id: 'input-1712', type: 'input', properties: { stateName: 'searchfield' } },
      grid({ query: 'SELECT * FROM t WHERE n = ${input.searchfield}' })
    ))).not.toContain('placeholderWithoutSource');
  });

  it('reports a dollar without braces - nobody but the tabs tile substitutes it', () => {
    expect(rules(page(grid({ query: 'SELECT * FROM t WHERE id = $tabParam' }))))
      .toContain('placeholderWithoutSource');
  });

  it('stays silent on $tabParam INSIDE a tabs tile - it is substituted there', () => {
    expect(rules(page({
      id: 'tabs',
      type: 'dynamictabs',
      dataset: '7',
      properties: { query: 'SELECT * FROM orders WHERE id = $tabParam' }
    }))).not.toContain('placeholderWithoutSource');
  });

  it('takes a dollar in text for text, not for a placeholder', () => {
    expect(rules(page(grid({ query: "SELECT * FROM t WHERE amount = '$100'" }))))
      .not.toContain('placeholderWithoutSource');
  });
});

describe('template not filled in', () => {
  it('reports the template a new grid tile is created with', () => {
    expect(rules(page(grid({ query: 'SELECT * FROM table WHERE id_field = $tabParam' }))))
      .toContain('templateNotFilledIn');
  });

  it('stays silent on a table that merely has a similar name', () => {
    expect(rules(page(grid({ query: 'SELECT * FROM table_history' }))))
      .not.toContain('templateNotFilledIn');
  });
});
