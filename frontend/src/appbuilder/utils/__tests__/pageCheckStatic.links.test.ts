import { describe, it, expect } from 'vitest';
import { checkStatic, type Environment } from '../pageCheckStatic';
import { page, rules, grid } from './pageCheckStaticFixtures';

describe('link targets', () => {
  const environment: Environment = {
    pages: [
      { id: 44, name: 'Order Analysis', published: true },
      { id: 55, name: 'Ticket Overview', published: false }
    ]
  };

  const withLink = (pageId: number) => page(grid({
    linkColumns: JSON.stringify({ eventid: { pageId, params: { event_id: 'eventid' } } })
  }));

  it('reports a link to a page that does not exist', () => {
    const findings = checkStatic(withLink(999), environment);
    expect(findings.map(f => f.rule)).toContain('targetPageMissing');
    expect(findings.find(f => f.rule === 'targetPageMissing')!.severity).toBe('error');
  });

  it('reports as a hint when the target has never been published', () => {
    const findings = checkStatic(withLink(55), environment);
    const finding = findings.find(f => f.rule === 'targetPageNotPublished');
    expect(finding).toBeDefined();
    expect(finding!.severity).toBe('hint');
  });

  it('stays silent on a link to a published page', () => {
    expect(rules(withLink(44), environment)).not.toContain('targetPageMissing');
    expect(rules(withLink(44), environment)).not.toContain('targetPageNotPublished');
  });

  it('stays silent entirely while nobody supplies the page list', () => {
    // Without an environment the rule must not guess - every link would be dead.
    expect(rules(withLink(999))).not.toContain('targetPageMissing');
  });

  it("finds a content table's link too", () => {
    const layout = page({
      id: 'details',
      type: 'contentviewtable',
      properties: {
        rows: JSON.stringify([{
          id: 'r1', label: 'Name', variables: [{ name: 'ch_name' }],
          concatenation: { link: { enabled: true, linkType: 'page', pageId: 999, params: { uuid: 'ch_uuid' } } }
        }])
      }
    });
    expect(rules(layout, environment)).toContain('targetPageMissing');
  });

  it("finds a breadcrumb's link too", () => {
    const layout = page({
      id: 'path',
      type: 'breadcrumb',
      properties: { items: JSON.stringify([{ label: 'Start', pageId: 999 }, { label: 'Here' }]) }
    });
    expect(rules(layout, environment)).toContain('targetPageMissing');
  });
});

describe('link field without a column', () => {
  it('reports a field that no query of the page returns', () => {
    const findings = checkStatic(page(
      grid({ query: 'SELECT eventid, status FROM tickets' }),
      {
        id: 'address',
        type: 'contentviewtable',
        properties: {
          rows: JSON.stringify([{
            id: 'r1', label: 'Delivery address', variables: [{ name: 'street' }],
            concatenation: { link: { enabled: true, linkType: 'page', pageId: 44, params: { entity_id: 'address_key' } } }
          }])
        }
      }
    ));
    const finding = findings.find(f => f.rule === 'linkFieldMissing');
    expect(finding).toBeDefined();
    expect(finding!.values.fields).toBe('address_key');
    expect(finding!.severity).toBe('hint');
  });

  it('stays silent when another tile of the page returns the field', () => {
    expect(rules(page(
      grid({ query: 'SELECT eventid, address_key FROM tickets' }),
      {
        id: 'address',
        type: 'contentviewtable',
        properties: {
          rows: JSON.stringify([{
            id: 'r1', label: 'Delivery address', variables: [{ name: 'street' }],
            concatenation: { link: { enabled: true, linkType: 'page', pageId: 44, params: { entity_id: 'address_key' } } }
          }])
        }
      }
    ))).not.toContain('linkFieldMissing');
  });

  it('stays silent as soon as one query of the page cannot be read', () => {
    // "SELECT * FROM t" can return anything. Making a finding out of that
    // reports a column to the author that does in fact exist.
    expect(rules(page(
      grid({ query: 'SELECT * FROM tickets' }),
      {
        id: 'address',
        type: 'contentviewtable',
        properties: {
          rows: JSON.stringify([{
            id: 'r1', label: 'Delivery address', variables: [{ name: 'street' }],
            concatenation: { link: { enabled: true, linkType: 'page', pageId: 44, params: { entity_id: 'address_key' } } }
          }])
        }
      }
    ))).not.toContain('linkFieldMissing');
  });
});
