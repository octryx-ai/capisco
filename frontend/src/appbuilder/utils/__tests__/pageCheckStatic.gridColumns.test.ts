import { describe, it, expect } from 'vitest';
import { checkStatic } from '../pageCheckStatic';
import { page, rules, grid } from './pageCheckStaticFixtures';

describe('column without data', () => {
  const columnsGrid = (props: Record<string, unknown>) => ({
    id: 'columnsGrid',
    type: 'aggrid',
    content: 'All Tickets',
    dataset: '7',
    properties: { query: 'SELECT eventid, status FROM tickets', ...props }
  });

  const finding = (layout: unknown) =>
    checkStatic(layout).find(f => f.rule === 'columnWithoutData');

  it('reports a visible column the query does not return', () => {
    const f = finding(page(columnsGrid({
      columnConfigs: JSON.stringify({
        eventid: { field: 'eventid', title: 'Event ID' },
        status: { field: 'status', title: 'Status' },
        tenant: { field: 'tenant', title: 'Tenant' }
      })
    })));
    expect(f?.severity).toBe('error');
    // The message names both numbers - only they make the finding checkable.
    expect(f?.values).toMatchObject({ count: 1, visible: 3, returned: 2, columns: 'tenant' });
  });

  it('stays silent when every visible column is in the select list', () => {
    expect(finding(page(columnsGrid({
      columnConfigs: JSON.stringify({
        eventid: { field: 'eventid', title: 'Event ID' },
        status: { field: 'status', title: 'Status' }
      })
    })))).toBeUndefined();
  });

  it('stays silent on a hidden column - it promises nobody anything', () => {
    // Without this exception the rule would fire on every grid that carries
    // most of a table's columns and hides the majority of them.
    expect(finding(page(columnsGrid({
      columnConfigs: JSON.stringify({
        eventid: { field: 'eventid' },
        tenant: { field: 'tenant', hidden: true },
        creator: { field: 'creator', hidden: 'true' }
      })
    })))).toBeUndefined();
  });

  it('takes the column name when no field of its own is configured', () => {
    expect(finding(page(columnsGrid({
      columnConfigs: JSON.stringify({ tenant: { title: 'Tenant' } })
    })))?.values.columns).toBe('tenant');
  });

  it('stays silent on a SELECT * - which columns arrive is not in the layout', () => {
    expect(finding(page(columnsGrid({
      query: 'SELECT * FROM tickets',
      columnConfigs: JSON.stringify({ tenant: { field: 'tenant' } })
    })))).toBeUndefined();
  });

  it("reads the subquery's columns for SELECT * FROM ( … )", () => {
    // A grid that does spell out its select list: there the list IS readable.
    expect(finding(page(columnsGrid({
      query: 'SELECT * FROM ( SELECT eventid, status FROM tickets ) t',
      columnConfigs: JSON.stringify({ tenant: { field: 'tenant' } })
    })))?.values.columns).toBe('tenant');
  });

  it('compares case-insensitively', () => {
    expect(finding(page(columnsGrid({
      query: 'SELECT e.eventid AS EVENTID, e.tenantid AS TENANTID FROM tickets e',
      columnConfigs: JSON.stringify({ eventid: { field: 'eventid' }, tenantid: { field: 'tenantid' } })
    })))).toBeUndefined();
  });

  it('reads the columns from a named page query too', () => {
    const layout = {
      version: '1.0',
      queries: [{ name: 'tickets', datasetId: '7', sql: 'SELECT eventid FROM tickets' }],
      containers: [{
        id: 'c1', type: 'container', components: [{
          id: 'columnsGrid', type: 'aggrid', content: 'Tickets',
          properties: {
            queryName: 'tickets',
            columnConfigs: JSON.stringify({ eventid: {}, tenant: {} })
          }
        }]
      }]
    };
    expect(finding(layout)?.values.columns).toBe('tenant');
  });

  it('stays silent on a grid without a query - the other rule covers that', () => {
    const findings = checkStatic(page({
      id: 'columnsGrid', type: 'aggrid', content: 'Tickets',
      properties: { columnConfigs: JSON.stringify({ tenant: {} }) }
    }));
    expect(findings.map(f => f.rule)).not.toContain('columnWithoutData');
  });

  it('stays silent on empty column settings', () => {
    expect(finding(page(columnsGrid({ columnConfigs: '{}' })))).toBeUndefined();
  });
});

describe('raw column header', () => {
  const withColumns = (configs: Record<string, unknown>) =>
    page(grid({ columnConfigs: JSON.stringify(configs) }));

  it('reports the database name in upper case', () => {
    const findings = checkStatic(withColumns({
      eventid: { field: 'eventid', title: 'EVENTID' },
      createdon: { field: 'createdon', title: 'CREATEDON' }
    }));
    const finding = findings.find(f => f.rule === 'rawHeading');
    expect(finding).toBeDefined();
    expect(finding!.values.count).toBe(2);
  });

  it('stays silent on a maintained title', () => {
    expect(rules(withColumns({
      eventid: { field: 'eventid', title: 'Event ID' },
      createdon: { field: 'createdon', title: 'Created On' }
    }))).not.toContain('rawHeading');
  });

  it('stays silent on a word that happens to match the column name', () => {
    // "Status" above the column `status` is a good header.
    expect(rules(withColumns({ status: { field: 'status', title: 'Status' } })))
      .not.toContain('rawHeading');
  });

  it('stays silent on short upper-case abbreviations', () => {
    // "ID", "SKU", "ISP" are meant that way and are not carelessness.
    expect(rules(withColumns({
      id: { field: 'id', title: 'ID' },
      isp: { field: 'isp', title: 'ISP' }
    }))).not.toContain('rawHeading');
  });

  it('stays silent on hidden columns', () => {
    // Grids often carry most of a table's columns and hide the majority.
    // Counting those reports tiles that have nothing wrong with them.
    expect(rules(withColumns({
      eventid: { field: 'eventid', title: 'EVENTID', hidden: true },
      status: { field: 'status', title: 'Status' }
    }))).not.toContain('rawHeading');
  });

  it('reports a visible column with no title at all too', () => {
    // Without a title the grid shows the column name itself.
    expect(rules(withColumns({ customer_id: { field: 'customer_id' } })))
      .toContain('rawHeading');
  });

  it('stays silent on a translation key as the title', () => {
    expect(rules(withColumns({ eventid: { field: 'eventid', title: 't:orders.eventid' } })))
      .not.toContain('rawHeading');
  });
});
