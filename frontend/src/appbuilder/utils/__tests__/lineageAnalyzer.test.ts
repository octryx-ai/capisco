import { describe, expect, it } from 'vitest';
import { analyzePageLineage } from '../lineageAnalyzer';

describe('analyzePageLineage', () => {
  it('traces inputs -> queries -> widgets -> events and detects broken and unused queries', () => {
    const graph = analyzePageLineage({
      queries: [
        { name: 'openAlerts', sql: 'SELECT * FROM alerts WHERE tenant = {{params.tenantId}}' },
        { name: 'orphanQuery', sql: 'SELECT 1' }
      ],
      containers: [
        {
          id: 'c1',
          type: 'container',
          layout: 'columns',
          layoutType: 'columns',
          disclosureTitle: 'KPI Summary',
          visibleRoles: 'ROLE_EDITOR, ROLE_ADMIN',
          components: [
            {
              id: 'card-1',
              type: 'card',
              properties: {
                title: 'Open Alerts',
                body: '{{queries.openAlerts.data.length}} alerts',
                visibleRoles: 'ROLE_APPROVER'
              },
              events: {
                onClick: [{ type: 'navigate', config: { page: '/tickets/detail' } }]
              }
            } as any,
            {
              id: 'table-1',
              type: 'aggrid',
              properties: {
                title: 'Broken Grid',
                queryName: 'missingQuery'
              }
            }
          ]
        }
      ]
    });

    expect(graph.summary.inputs).toBe(1);
    expect(graph.summary.queries).toBe(3); // openAlerts + orphanQuery + missingQuery (broken)
    expect(graph.summary.widgets).toBe(2);
    expect(graph.summary.actions).toBe(1);
    expect(graph.summary.unusedQueries).toBe(1);
    expect(graph.summary.brokenRefs).toBeGreaterThanOrEqual(2); // missingQuery + table-1
    expect(graph.referencedParams).toEqual(['tenantId']);
    expect(graph.referencedRoles).toEqual(expect.arrayContaining(['ROLE_EDITOR', 'ROLE_ADMIN', 'ROLE_APPROVER']));

    const orphan = graph.nodes.find((n) => n.id === 'query:orphanQuery');
    expect(orphan?.health).toBe('unused');
    const missing = graph.nodes.find((n) => n.id === 'query:missingQuery');
    expect(missing?.health).toBe('broken');
  });

  it('recognizes contextQuery and derive.from dependencies as used queries', () => {
    const graph = analyzePageLineage({
      queries: [
        { name: 'baseData', sql: 'SELECT * FROM events WHERE status = ${filter.status}' },
        { name: 'derivedSummary', derive: { from: 'baseData' } },
        { name: 'ctxSource', sql: 'SELECT tenant_id FROM ctx' },
        { name: 'ctxConsumer', contextQuery: 'ctxSource', sql: 'SELECT * FROM items' },
      ],
      containers: [
        {
          id: 'c1',
          type: 'container',
          layout: 'columns',
          layoutType: 'columns',
          components: [
            { id: 'stat-1', type: 'stat', properties: { queryName: 'derivedSummary' } },
            { id: 'tbl-1', type: 'aggrid', properties: { queryName: 'ctxConsumer' } },
          ],
        },
      ],
    });

    expect(graph.summary.unusedQueries).toBe(0);
    expect(graph.nodes.find((n) => n.id === 'query:baseData')?.health).toBe('ok');
    expect(graph.nodes.find((n) => n.id === 'query:ctxSource')?.health).toBe('ok');
    expect(graph.nodes.find((n) => n.id === 'filter:status')?.label).toBe('${filter.status}');
  });
});
