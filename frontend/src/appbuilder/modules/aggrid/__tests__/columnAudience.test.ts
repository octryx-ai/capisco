import { describe, expect, it, vi } from 'vitest';
import {
  columnAudience,
  columnHiddenForView,
  selectableColumnIds,
  constrainColumnSettings,
  columnChooserState,
  columnLayoutState,
  privateViewNameAvailable,
  matchingChooserColumns
} from '../shared/columnAudience';
const configs: any = {
  ticket: { field: 'ticket' },
  customer: { field: 'customer', audience: 'optional', hidden: true },
  technical: { field: 'technical', hidden: true },
  secret: { field: 'secret', audience: 'optional', visibleRoles: 'ADMIN' },
  internal: { field: 'internal', audience: 'internal', hidden: false },
  newer: { field: 'newer', audience: 'optional' }
};
const defs = Object.keys(configs)
  .map(field => ({ field, hide: field !== 'ticket' }))
  .concat([
    { field: 'dynamic', hide: false },
    { field: '__select', hide: false }
  ]);
describe('published user column contract', () => {
  it('reserves all spellings of Default and prevents case-insensitive private-view collisions', () => {
    for (const name of ['Default', ' default ', 'DEFAULT', 'my VIEW']) expect(privateViewNameAvailable(name, [{ id: 'My view', name: 'My view' }])).toBe(false);
    expect(privateViewNameAvailable('Overview', [{ id: 'My view' }])).toBe(true);
  });
  it('keeps legacy hidden internal and explicit optional separate', () => {
    expect(columnAudience({ hidden: true })).toBe('internal');
    expect(columnAudience({ hidden: false })).toBe('default');
    expect(columnAudience({ audience: 'optional', hidden: true })).toBe('optional');
    expect(selectableColumnIds(defs, configs, ['ROLE_USER'])).toEqual(['ticket', 'customer', 'newer']);
  });
  it('offers a role-restricted optional column only to the permitted role', () => {
    expect(selectableColumnIds(defs, configs, ['ROLE_ADMIN'])).toContain('secret');
    expect(columnHiddenForView('secret', configs, { columnOrder: ['secret'], hiddenColumns: [] }, ['USER'])).toBe(true);
  });
  it('clamps old or tampered private views including role, unknown, width, pin and sorting', () => {
    const safe = constrainColumnSettings(
      {
        columnOrder: ['secret', 'customer', 'dynamic', 'technical', 'customer'],
        hiddenColumns: [],
        columnWidths: { secret: 600, customer: 320, dynamic: 900, ticket: -1, newer: Infinity },
        pinnedColumns: { left: ['secret', 'customer'] },
        sortConfig: [
          { colId: 'secret', sort: 'asc' },
          { colId: 'ticket', sort: 'desc' }
        ]
      },
      defs,
      configs,
      ['USER']
    );
    expect(safe.columnOrder.slice(0, 2)).toEqual(['__select', 'customer']);
    expect(safe.columnOrder.filter(id => id === 'customer')).toHaveLength(1);
    expect(safe.hiddenColumns).toEqual(expect.arrayContaining(['technical', 'secret', 'internal', 'newer']));
    expect(safe.hiddenColumns).not.toContain('dynamic');
    expect(safe.columnWidths).toEqual({ customer: 320 });
    expect(safe.pinnedColumns.left).toEqual(['customer']);
    expect(safe.sortConfig).toEqual([{ colId: 'ticket', sort: 'desc' }]);
  });
  it('restores explicit optional selection but never reveals a newly added optional field', () => {
    const view = { columnOrder: ['customer', 'ticket'], hiddenColumns: [], columnWidths: { customer: 277, ticket: 140 } };
    const restored = constrainColumnSettings(view, defs, configs, ['USER']);
    expect(restored.hiddenColumns).not.toContain('customer');
    expect(restored.hiddenColumns).toContain('newer');
    expect(restored.columnWidths.customer).toBe(277);
    expect(constrainColumnSettings(restored, defs, configs, ['USER'])).toEqual(restored);
  });
  it('retains no-config legacy visibility and never offers its dynamic fields', () => {
    const legacy = [
      { field: 'legacy', hide: false },
      { field: 'context', hide: true }
    ];
    expect(selectableColumnIds(legacy, {}, ['USER'])).toEqual([]);
    const safe = constrainColumnSettings({ columnOrder: ['context'], hiddenColumns: [], columnWidths: { context: 600 } }, legacy, {}, ['USER']);
    expect(safe.columnOrder).toEqual(['legacy', 'context']);
    expect(safe.hiddenColumns).toEqual(['context']);
    expect(safe.columnWidths).toEqual({});
  });
  it('keeps a newly optional field unchecked when another checkbox changes or the dialog reopens', () => {
    const older = { columnOrder: ['ticket'], hiddenColumns: ['technical'] };
    const opened = columnChooserState(older, defs, configs, ['USER']);
    expect(opened.visibility.newer).toBe(false);
    expect(opened.visibility.customer).toBe(false);
    const visibility = { ...opened.visibility, ticket: false };
    const saved = { columnOrder: opened.order, hiddenColumns: opened.order.filter(id => !visibility[id]) };
    expect(columnChooserState(saved, defs, configs, ['USER']).visibility.newer).toBe(false);
    const revised = { ...configs, added: { field: 'added', audience: 'optional' } } as any;
    const afterRevision = columnChooserState(saved, [...defs, { field: 'added' }], revised, ['USER']);
    expect(afterRevision.visibility.added).toBe(false);
    expect(afterRevision.visibility.newer).toBe(false);
  });
  it('restores fixed width, order, pinning and sort through AG34 column state', () => {
    const state = columnLayoutState(
      {
        columnOrder: ['customer', 'ticket'],
        hiddenColumns: [],
        columnWidths: { customer: 277 },
        pinnedColumns: { left: ['customer'] },
        sortConfig: [{ colId: 'customer', sort: 'desc', sortIndex: 0 }]
      },
      defs,
      configs,
      ['USER']
    );
    expect(state.find(s => s.colId === 'customer')).toMatchObject({ width: 277, flex: null, pinned: 'left', sort: 'desc', sortIndex: 0, hide: false });
    expect(state.find(s => s.colId === 'newer')?.hide).toBe(true);
  });
});

it('searches translated labels and technical IDs, and bulk changes only permitted matched columns', () => {
  const defs = [
    { field: 'clientid', headerName: 'Tenant' },
    { field: 'internal_tenant', headerName: 'Tenant internal' },
    { field: 'optional_tenant', headerName: 'Tenant group' },
    { field: 'ticketid', headerName: 'Ticket number' },
    { field: 'unknown', headerName: 'Tenant unknown' }
  ];
  const cfg: any = {
    clientid: { field: 'clientid' },
    internal_tenant: { field: 'internal_tenant', audience: 'internal' },
    optional_tenant: { field: 'optional_tenant', audience: 'optional' },
    ticketid: { field: 'ticketid' }
  };
  const order = defs.map(def => def.field);
  const allowed = selectableColumnIds(defs, cfg, ['USER']);
  const visibility = { clientid: false, internal_tenant: false, optional_tenant: true, ticketid: true, unknown: false };
  const matches = matchingChooserColumns(order, defs, allowed, 'tEnAnT', visibility, 'all');
  expect(matches).toEqual(['clientid', 'optional_tenant']);
  expect(matchingChooserColumns(order, defs, allowed, 'CLIENTID', visibility, 'all')).toEqual(['clientid']);
  expect(matchingChooserColumns(order, defs, allowed, 'Tenant', visibility, 'hidden')).toEqual(['clientid']);
  const enabled = { ...visibility };
  matches.forEach(id => {
    enabled[id] = true;
  });
  expect(enabled).toEqual({ ...visibility, clientid: true });
  const disabled = { ...visibility };
  matchingChooserColumns(order, defs, allowed, 'Tenant', visibility, 'visible').forEach(id => {
    disabled[id] = false;
  });
  expect(disabled).toEqual({ ...visibility, optional_tenant: false });
});

it('retains old restrictive private hiding without granting unknown selection, order or widths', () => {
  const defs = [
    { field: 'ticket', hide: false },
    { field: 'legacy', hide: false },
    { field: 'context', hide: true }
  ];
  const cfg: any = { ticket: { field: 'ticket' } };
  const saved = { columnOrder: ['legacy', 'ticket', 'context'], hiddenColumns: ['legacy'], columnWidths: { legacy: 277, context: 310 } };
  const restored = constrainColumnSettings(saved, defs, cfg, ['USER']);
  expect(restored.hiddenColumns).toEqual(['legacy', 'context']);
  expect(restored.columnOrder).toEqual(['ticket', 'legacy', 'context']);
  expect(restored.columnWidths).toEqual({});
  expect(selectableColumnIds(defs, cfg, ['USER'])).toEqual(['ticket']);
  expect(columnHiddenForView('context', cfg, { hiddenColumns: [] }, ['USER'], true)).toBe(true);
});
