import { describe, it, expect } from 'vitest';
import { checkStatic } from '../pageCheckStatic';
import { page, rules, grid } from './pageCheckStaticFixtures';

describe('tile without a query', () => {
  it('reports a data tile without a data source and without a query', () => {
    const findings = checkStatic(page({ id: 'map', type: 'geomap', content: 'Map', properties: {} }));
    expect(findings.map(f => f.rule)).toEqual(['tileWithoutQuery']);
    expect(findings[0].severity).toBe('error');
  });

  it('stays silent when the tile hangs on a named page query', () => {
    const layout = {
      version: '1.0',
      queries: [{ name: 'places', datasetId: '7', sql: 'SELECT lat, lon FROM places' }],
      containers: [{
        id: 'c1', type: 'container',
        components: [{ id: 'map', type: 'geomap', properties: { queryName: 'places' } }]
      }]
    };
    expect(rules(layout)).not.toContain('tileWithoutQuery');
  });

  it('stays silent on a tile that needs no data at all', () => {
    expect(rules(page({ id: 'title', type: 'heading', content: 'Overview', properties: { level: '2' } })))
      .not.toContain('tileWithoutQuery');
  });

  it('stays silent on a content table without a query - it lives off the selection', () => {
    expect(rules(page(
      grid(),
      { id: 'details', type: 'contentviewtable', properties: { rows: '[]', listenTo: 'capiscoSelectedRow' } }
    ))).not.toContain('tileWithoutQuery');
  });

  // For these types a query is the ONLY route to content: they have neither a
  // fixed entry in their properties nor do they show another tile's selected
  // row.
  it.each(['graph', 'tree', 'roc', 'confusion', 'pivot', 'sankey', 'timeline'])(
    'reports %s without a data source - without a query the tile stays empty',
    (kindName) => {
      expect(rules(page({ id: 'k', type: kindName, content: 'Tile', properties: {} })))
        .toContain('tileWithoutQuery');
    }
  );

  it('reports each of those tiles exactly once, even all together', () => {
    const kinds = ['graph', 'tree', 'roc', 'confusion', 'pivot', 'sankey', 'timeline'];
    const findings = checkStatic(page(...kinds.map((kindName, i) => ({
      id: `k${i}`, type: kindName, content: kindName, properties: {}
    }))));
    expect(findings.filter(f => f.rule === 'tileWithoutQuery')).toHaveLength(kinds.length);
  });

  it('stays silent on the same types with a data source and a query', () => {
    const kinds = ['graph', 'tree', 'roc', 'confusion', 'pivot', 'sankey', 'timeline'];
    expect(rules(page(...kinds.map((kindName, i) => ({
      id: `k${i}`, type: kindName, content: kindName, dataset: '7',
      properties: { query: 'SELECT source, target, value FROM edges' }
    }))))).not.toContain('tileWithoutQuery');
  });

  // The counter-check to the list: these types manage without a query of their
  // own. For them the finding would be wrong - they show a fixed value or
  // another tile's selected row.
  it.each([
    ['badge', { mapping: '{"01":{"text":"Escalation"}}' }],
    ['icon', { icon: 'ShieldAlert' }],
    ['image', { src: 'data:image/gif;base64,R0lGOD' }],
    ['keyvalue', { pairs: '[{"label":"Product","value":"1234"}]' }],
    ['codeviewer', { code: 'SELECT 1' }],
    ['jsonviewer', { source: 'selection' }],
    ['delimitedtable', { field: 'hints' }],
    ['comment', { entity: 'ticket' }],
    ['form', { fields: '[{"name":"amount"}]' }],
    ['funnel', { stages: '[{"label":"Received","value":100}]' }],
    ['gauge', { value: '68' }],
    ['bignumber', { value: '42' }],
    ['stat', { value: '42' }],
    ['list', { mappingListId: '3' }]
  ])('stays silent on %s - this tile needs no query of its own', (kindName, props) => {
    expect(rules(page(grid(), { id: 'k', type: kindName, content: 'Tile', properties: props })))
      .not.toContain('tileWithoutQuery');
  });
});

describe('tile without content', () => {
  it('reports an HTML tile with an empty template', () => {
    const findings = checkStatic(page(
      grid(),
      { id: 'hint', type: 'html', content: 'Status hint', properties: { html: '', listenTo: 'capiscoSelectedRow' } }
    ));
    expect(findings.map(f => f.rule)).toEqual(['tileWithoutContent']);
  });

  it('stays silent when the template contains something', () => {
    expect(rules(page(
      grid(),
      { id: 'hint', type: 'html', properties: { html: '<p>${alert_text}</p>' } }
    ))).not.toContain('tileWithoutContent');
  });

  it('stays silent on the older shape where the content sits in content', () => {
    expect(rules(page({ id: 'legacy', type: 'html', content: '<p>Fixed text</p>', properties: {} })))
      .not.toContain('tileWithoutContent');
  });
});

describe('event without a sender', () => {
  it('reports a tile waiting for a selection that nobody sends', () => {
    const findings = checkStatic(page({
      id: 'hints',
      type: 'html',
      content: 'Hints',
      properties: { html: '<p>${hint_text}</p>', listenTo: 'rowSelected' }
    }));
    expect(findings.map(f => f.rule)).toContain('eventWithoutSender');
    // It can be intentional, hence a hint - and the message names both: which
    // tile and which event.
    expect(findings[0].severity).toBe('hint');
    expect(findings[0].values).toMatchObject({ tile: 'Hints', event: 'rowSelected' });
  });

  it('stays silent as soon as a grid tile is on the page', () => {
    expect(rules(page(
      grid(),
      { id: 'hints', type: 'html', properties: { html: '<p>${hint_text}</p>' } }
    ))).not.toContain('eventWithoutSender');
  });

  it('stays silent on a detail tile that fetches its row via the address', () => {
    // The most common case: the template is full of row fields, but the tile
    // fetches the row itself via ${param.x}.
    expect(rules(page({
      id: 'hints',
      type: 'html',
      properties: {
        html: '<p>${hint_detail}</p>',
        dataset: '7',
        detailQuery: 'SELECT * FROM orders WHERE id = ${param.order_id}',
        listenTo: 'capiscoSelectedRow'
      }
    }))).not.toContain('eventWithoutSender');
  });

  it('stays silent when only address parameters are involved', () => {
    expect(rules(page({
      id: 'attachments',
      type: 'document',
      properties: { entityKey: 'Event Id', entityValue: '${param.customer_id}', listenTo: 'capiscoSelectedRow' }
    }))).not.toContain('eventWithoutSender');
  });

  it('stays silent on a custom name that a form sets', () => {
    expect(rules(page(
      { id: 'form', type: 'formbuilder', properties: { schema: '{"exposeAsVariable":"request"}' } },
      { id: 'display', type: 'html', properties: { html: '<p>${amount}</p>', listenTo: 'request' } }
    ))).not.toContain('eventWithoutSender');
  });

  it('stays silent on a name that a setVariable action sets', () => {
    expect(rules(page(
      {
        id: 'button',
        type: 'button',
        properties: {},
        events: { onClick: [{ actionType: 'setVariable', config: { variableName: 'selection' } }] }
      },
      { id: 'display', type: 'html', properties: { html: '<p>${amount}</p>', listenTo: 'selection' } }
    ))).not.toContain('eventWithoutSender');
  });
});
