import { describe, expect, it } from 'vitest';
import '../../modules';
import { composeLayout, GeneratePlan } from '../composeLayout';

const plan: GeneratePlan = {
  tiles: [
    { id: 'w1', widget: 'chart', variant: 'line', label: 'Open tickets per day',
      query: { name: 'gen_tickets_per_day', datasetId: 'tickets', sql: 'SELECT created_at AS day, count(*) AS value FROM tickets GROUP BY 1' },
      fields: { xField: 'day', yFields: 'value' } },
    { id: 'w2', widget: 'bignumber', label: 'Open tickets',
      query: { name: 'gen_open_tickets', datasetId: 'tickets', sql: 'SELECT count(*) AS value FROM tickets' },
      fields: { valueField: 'value' } },
    { id: 'w3', widget: 'aggrid', label: 'Open tickets list',
      query: { name: 'gen_ticket_list', datasetId: 'tickets', sql: 'SELECT ticket_id, status FROM tickets' },
      fields: {} }
  ]
};

describe('composeLayout', () => {
  it('builds KPI strip first, then charts, then full-width tables from module defaults', () => {
    const { layout, added } = composeLayout(plan, null);
    const types = layout.containers.map((c: any) => c.components.map((x: any) => x.type));
    expect(types).toEqual([['bignumber'], ['chart'], ['aggrid']]);
    expect(layout.containers[2].layout).toBe('full-width');
    expect(added.map((a) => a.componentId)).toEqual(['gen-w2', 'gen-w1', 'gen-w3']);

    const chart = layout.containers[1].components[0];
    expect(chart.content).toBe('Open tickets per day');
    expect(chart.properties).toMatchObject({ chartType: 'line', queryName: 'gen_tickets_per_day', xField: 'day', yFields: 'value' });
    // The AG Grid sample SQL must not survive: the page query feeds the table.
    expect(layout.containers[2].components[0].properties.query).toBe('');
    expect(layout.queries.map((q: any) => q.name)).toEqual(['gen_tickets_per_day', 'gen_open_tickets', 'gen_ticket_list']);
  });

  it('is deterministic, so the preview shows exactly what is applied', () => {
    expect(composeLayout(plan, null).layout).toEqual(composeLayout(plan, null).layout);
  });

  it('appends to an existing page and keeps query names unique', () => {
    const current = { version: 1, settings: { title: 'Ops' }, containers: [{ id: 'c1', type: 'container', components: [] }],
      queries: [{ name: 'gen_open_tickets', datasetId: 'x', sql: 'SELECT 1' }] };
    const { layout } = composeLayout(plan, current);
    expect(layout.containers[0].id).toBe('c1');
    expect(layout.settings.title).toBe('Ops');
    expect(layout.queries.map((q: any) => q.name)).toContain('gen_open_tickets_2');
    const kpi = layout.containers.find((c: any) => c.components.some((x: any) => x.type === 'bignumber'));
    expect(kpi.components[0].properties.queryName).toBe('gen_open_tickets_2');
    expect(current.queries).toHaveLength(1);
  });

  it('reports page-check findings only for the generated widgets', () => {
    const broken: GeneratePlan = { tiles: [{ id: 'h', widget: 'heatmap', label: 'Grid',
      query: { name: 'gen_grid', datasetId: 'a', sql: 'SELECT a, b, c FROM t' },
      fields: { xField: 'nope', yField: 'b', valueField: 'c' } }] };
    const { checks } = composeLayout(broken, null);
    expect(checks.some((f) => f.componentId === 'gen-h' && f.rule === 'fieldMappingMissing')).toBe(true);
  });
});
