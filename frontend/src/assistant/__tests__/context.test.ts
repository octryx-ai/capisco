import { captureContext, registerAssistantContext, emptyContext } from '../context';
import { registerAppBuilderStore } from '../../appbuilder/store/storeRegistry';
afterEach(() => {
  delete (window as any).appBuilderPageId;
  delete (window as any).capiscoSelectedRows;
});
it('projects reference keys only, never loaded personal or result fields', () => {
  const w = window as any;
  w.appBuilderPageId = 7;
  w.capiscoSelectedRowOwner = 'grid';
  w.capiscoSelectedRows = [{ id: 12, amount: 99, email: 'DO NOT SEND' }];
  registerAppBuilderStore({ getState: () => ({ containers: [{ components: [{ id: 'grid', dataset: '9' }] }] }) } as any);
  const rule = { dataset: 'orders', datasetId: 9, keyColumns: ['id'], fields: ['id', 'amount'], dataAsOf: 'Unknown' };
  expect(captureContext('/app/orders', [rule], false).selections).toEqual([]);
  const result = captureContext('/app/orders', [rule], true);
  expect(result.selections).toEqual([{ dataset: 'orders', keys: { id: 12 } }]);
  expect(JSON.stringify(result)).not.toContain('email');
  expect(JSON.stringify(result)).not.toContain('amount');
});
it('accepts a module context supplier without AppBuilder coupling', () => {
  const c = { ...emptyContext(), pageId: 15 };
  const remove = registerAssistantContext('module', path => (path === '/module' ? c : null));
  expect(captureContext('/module', [], false)).toEqual(c);
  remove();
  expect(captureContext('/module', [], false)).toEqual(emptyContext());
});

it.each(['orders', '9'])('resolves a stable dataset name or numeric ID: %s', reference => {
  const w = window as any;
  w.appBuilderPageId = 7;
  w.capiscoSelectedRowOwner = 'grid';
  w.capiscoSelectedRows = [{ id: '9223372036854775807' }];
  registerAppBuilderStore({ getState: () => ({ containers: [{ components: [{ id: 'grid', dataset: reference }] }] }) } as any);
  expect(
    captureContext('/app/orders', [{ dataset: 'orders', datasetId: 9, keyColumns: ['id'], fields: ['id'], dataAsOf: 'Unknown' }], true).selections
  ).toEqual([{ dataset: 'orders', keys: { id: '9223372036854775807' } }]);
});
it('resolves stable-name datasets through named page queries', () => {
  const w = window as any;
  w.appBuilderPageId = 7;
  w.capiscoSelectedRowOwner = 'grid';
  w.capiscoSelectedRows = [{ id: 12 }];
  registerAppBuilderStore({
    getState: () => ({ containers: [{ components: [{ id: 'grid', properties: { queryName: 'rows' } }] }], pageQueries: { rows: { datasetId: 'orders' } } })
  } as any);
  expect(
    captureContext('/app/orders', [{ dataset: 'orders', datasetId: 9, keyColumns: ['id'], fields: ['id'], dataAsOf: 'Unknown' }], true).selections.length
  ).toBe(1);
});
it.each([Number.MAX_SAFE_INTEGER + 1, Infinity, NaN, 0.1])('rejects numeric reference keys that cannot be represented safely: %s', value => {
  const w = window as any;
  w.appBuilderPageId = 7;
  w.capiscoSelectedRowOwner = 'grid';
  w.capiscoSelectedRows = [{ id: value }];
  registerAppBuilderStore({ getState: () => ({ containers: [{ components: [{ id: 'grid', dataset: 'orders' }] }] }) } as any);
  expect(
    captureContext('/app/orders', [{ dataset: 'orders', datasetId: 9, keyColumns: ['id'], fields: ['id'], dataAsOf: 'Unknown' }], true).selections
  ).toEqual([]);
});

import { inspectSelection } from '../context';
it('reports a marked but blocked row locally and never includes its key or payload', () => {
  const w = window as any;
  w.appBuilderPageId = 18;
  w.capiscoSelectedRowOwner = 'grid';
  w.capiscoSelectedRows = [{ id: 'SECRET-KEY', note: 'RAW-NOTE' }];
  registerAppBuilderStore({ getState: () => ({ containers: [{ components: [{ id: 'grid', dataset: 2 }] }] }) } as any);
  expect(inspectSelection([]).feedback).toMatchObject({ selected: 1, approved: 0, blocked: 1, reason: 'blocked' });
  expect(JSON.stringify(captureContext('/appbuilder/18/view', [], true))).not.toMatch(/SECRET-KEY|RAW-NOTE|selected|feedback/);
});
it('distinguishes unbound tables, missing keys, the three-reference limit and stale selection', () => {
  const w = window as any;
  w.appBuilderPageId = 18;
  w.capiscoSelectedRowOwner = 'grid';
  w.capiscoSelectedRows = [{ id: 1 }];
  registerAppBuilderStore({ getState: () => ({ containers: [{ components: [{ id: 'grid' }] }] }) } as any);
  const rules = [{ dataset: 'orders', datasetId: 2, keyColumns: ['id', 'tenant'], fields: ['id', 'tenant'], dataAsOf: 'Unknown' }];
  expect(inspectSelection(rules).feedback.reason).toBe('unbound');
  registerAppBuilderStore({
    getState: () => ({ containers: [{ components: [{ id: 'outer', type: 'container', components: [{ id: 'grid', dataset: 2 }] }] }] })
  } as any);
  expect(inspectSelection(rules).feedback).toMatchObject({ reason: 'missingKeys', missingKeys: 1, approved: 0 });
  w.capiscoSelectedRows = [1, 2, 3, 4].map(id => ({ id, tenant: 6, raw: 'never' }));
  expect(inspectSelection(rules).feedback).toMatchObject({ reason: 'limit', approved: 3, selected: 4, excess: 1 });
  expect(inspectSelection(rules, true)).toMatchObject({ selections: [], feedback: { reason: 'stale', approved: 0 } });
  w.capiscoSelectionPageId = 17;
  expect(captureContext('/appbuilder/18/view', rules, true).selections).toEqual([]);
  delete w.capiscoSelectionPageId;
});
import { selectionBinding } from '../context';
it('tracks a dataset switch made through properties.dataset', () => {
  const w = window as any;
  w.appBuilderPageId = 18;
  w.capiscoSelectedRowOwner = 'grid';
  w.capiscoSelectedRows = [{ id: 1 }];
  const owner = { id: 'grid', properties: { dataset: 2 } };
  registerAppBuilderStore({ getState: () => ({ containers: [{ components: [owner] }] }) } as any);
  const before = selectionBinding();
  owner.properties.dataset = 3;
  expect(selectionBinding()).not.toBe(before);
  expect(inspectSelection([{ dataset: 'orders', datasetId: 2, keyColumns: ['id'], fields: ['id'], dataAsOf: 'Unknown' }]).feedback.reason).toBe('blocked');
});
it('filters record references by selected model for grids and module adapters', () => {
  const w = window as any;
  w.appBuilderPageId = 18;
  w.capiscoSelectedRowOwner = 'grid';
  w.capiscoSelectedRows = [{ id: 1 }];
  registerAppBuilderStore({ getState: () => ({ containers: [{ components: [{ id: 'grid', dataset: 2 }] }] }) } as any);
  const rule = { dataset: 'orders', datasetId: 2, keyColumns: ['id'], fields: ['id'], dataAsOf: 'Unknown', allowedModels: ['default', 'reasoning', 'local'] };
  for (const model of rule.allowedModels) expect(captureContext('/appbuilder/18/view', [rule], true, model).selections).toHaveLength(1);
  expect(inspectSelection([rule], false, 'fast').feedback.reason).toBe('modelBlocked');
  expect(captureContext('/appbuilder/18/view', [rule], true, 'fast').selections).toEqual([]);
  const remove = registerAssistantContext('refunds', () => ({ pageId: 15, draft: false, filters: {}, selections: [{ dataset: 'orders', keys: { id: 1 } }] }));
  try {
    expect(captureContext('/refunds', [rule], true, 'fast').selections).toEqual([]);
    expect(captureContext('/refunds', [rule], true, 'reasoning').selections).toHaveLength(1);
  } finally {
    remove();
  }
});
