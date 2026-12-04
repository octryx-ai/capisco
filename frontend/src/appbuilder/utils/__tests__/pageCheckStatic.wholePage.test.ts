import { describe, it, expect } from 'vitest';
import { checkStatic, countFindings } from '../pageCheckStatic';
import { page, grid } from './pageCheckStaticFixtures';

describe('whole page', () => {
  it('reports nothing on a clean page', () => {
    const layout = {
      version: '1.0',
      queries: [{ name: 'tickets', datasetId: '7', sql: 'SELECT eventid FROM tickets' }],
      containers: [{
        id: 'c1',
        type: 'container',
        components: [
          grid({ columnConfigs: JSON.stringify({ eventid: { field: 'eventid', title: 'Event ID' } }) }),
          {
            id: 'details',
            type: 'contentviewtable',
            properties: { rows: '[]', listenTo: 'capiscoSelectedRow' }
          }
        ]
      }]
    };
    expect(checkStatic(layout, {
      pages: [{ id: 44, name: 'Order Analysis', published: true }],
      thisPage: { id: 44, name: 'Order Analysis' },
      menuPaths: ['/operations/order-analysis'],
      linkedFrom: [],
      languages: [{ code: 'en', isDefault: true }],
      translations: { en: [] }
    })).toEqual([]);
  });

  it('tolerates nonsense as input', () => {
    expect(checkStatic(null)).toEqual([]);
    expect(checkStatic('not a layout')).toEqual([]);
    expect(checkStatic({ containers: 'broken' })).toEqual([]);
  });

  it('counts errors and hints separately', () => {
    const findings = checkStatic(page(
      { id: 'map', type: 'geomap', properties: {} },
      { id: 'hints', type: 'html', properties: { html: '<p>${x}</p>', listenTo: 'rowSelected' } }
    ));
    expect(countFindings(findings)).toEqual({ error: 1, hints: 1 });
  });
});
