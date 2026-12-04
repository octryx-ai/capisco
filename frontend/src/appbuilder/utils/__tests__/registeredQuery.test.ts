import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dataSourceFetch, datasetFetch, sqlFor, sqlWithValues, EXTERNAL_SOURCE_LIMIT } from '../registeredQuery';
import { appendToSql, wrapSql } from '../sqlWrap';

/**
 * Registered statements: in the viewer the browser sends the statement's template and the values of its
 * placeholders, never filled SQL - the server takes the SQL from the published page.
 */
describe('registered statements', () => {
  const w = window as any;
  let calls: { url: string; body: any }[];

  beforeEach(() => {
    calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init?.body)) });
      return new Response('{"rows":[]}', { status: 200 });
    }));
    w.appBuilderPageId = 240;
    w.appBuilderPageParams = { customer: "demo.customer1' OR '1'='1" };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    w.appBuilderRegistered = undefined;
    w.appBuilderPageId = undefined;
    w.appBuilderPageParams = {};
  });

  it('the viewer sends template and values - the SQL never leaves the page', async () => {
    w.appBuilderRegistered = true;
    const template = "SELECT * FROM own WHERE u = '${param.customer}'";
    await datasetFetch('/api/datasets/45/query', { method: 'POST', body: JSON.stringify({ query: sqlFor(template, null), limit: 10 }) });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('/api/appbuilder/v2/pages/240/run');
    expect(calls[0].body).toMatchObject({ template, datasetId: 45, limit: 10, values: { 'param.customer': "demo.customer1' OR '1'='1" } });
    expect(calls[0].body.wrapper).toBeUndefined();
    expect(JSON.stringify(calls[0].body)).not.toContain("u = 'demo.customer1");
  });

  it("the grid's filter hull goes along around the statement, its values as parameters", async () => {
    w.appBuilderRegistered = true;
    const base = sqlFor('SELECT * FROM orders', null);
    const query = appendToSql(wrapSql(base, '__sp'), 'WHERE ("status" = ?) LIMIT 26 OFFSET 0');
    await datasetFetch('/api/datasets/45/query', { method: 'POST', body: JSON.stringify({ query, params: ['active'] }) });
    expect(calls[0].body.template).toBe('SELECT * FROM orders');
    expect(calls[0].body.wrapper).toBe('SELECT * FROM (\n__BASE__\n) AS __sp\nWHERE ("status" = ?) LIMIT 26 OFFSET 0');
    expect(calls[0].body.params).toEqual(['active']);
  });

  it('an external data source goes the same way, with its key, its tab value as a value', async () => {
    w.appBuilderRegistered = true;
    const sql = sqlWithValues('SELECT * FROM orders WHERE region = $tabParam', { tabParam: "x' OR 1=1" }, () => 'free');
    await dataSourceFetch('svc-a', sql);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toMatch(/\/api\/appbuilder\/v2\/pages\/240\/run$/);
    expect(calls[0].body).toMatchObject({ template: 'SELECT * FROM orders WHERE region = $tabParam', dataSourceKey: 'svc-a',
      values: { tabParam: "x' OR 1=1" } });
    expect(calls[0].body.datasetId).toBeUndefined();
  });

  it('the editor reads an external data source over its workbench, the answer in the run shape', async () => {
    w.appBuilderRegistered = false;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url.endsWith('/api/datasources')) {
        return new Response(JSON.stringify([{ id: 3, externalDatabaseName: 'other' }, { id: 7, externalDatabaseName: 'svc-a' }]), { status: 200 });
      }
      return new Response(JSON.stringify({ columns: ['id'], rows: [{ id: 1 }], rowCount: 1, truncated: false }), { status: 200 });
    }));
    const response = await dataSourceFetch('svc-a', 'SELECT id FROM orders');
    expect(calls.map(c => c.url)).toEqual([expect.stringMatching(/\/api\/datasources$/), expect.stringMatching(/\/api\/workbench\/7\/query$/)]);
    expect(calls[1].body).toEqual({ sql: 'SELECT id FROM orders', limit: EXTERNAL_SOURCE_LIMIT });
    expect(calls.some(c => c.url.includes('/api/datasource/'))).toBe(false);
    expect(await response.json()).toMatchObject({ success: true, data: [{ id: 1 }], rowCount: 1, columns: ['id'], hasMore: false });
  });

  it('an unknown key is a 404 without a query', async () => {
    w.appBuilderRegistered = false;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push({ url, body: undefined });
      return new Response('[]', { status: 200 });
    }));
    const response = await dataSourceFetch('nope', 'SELECT 1');
    expect(response.status).toBe(404);
    expect(calls).toHaveLength(1);
  });

  it('a statement with translated texts tells the server the viewer\'s language', async () => {
    w.appBuilderRegistered = true;
    const template = "SELECT '${t:orderStatus.query.ok}' AS label";
    await datasetFetch('/api/datasets/45/query', { method: 'POST', body: JSON.stringify({ query: sqlFor(template, null) }) });
    expect(calls[0].body.values['user.language']).toMatch(/^[a-z]{2}/);
  });

  it('the App Builder (editor) keeps sending free SQL', async () => {
    w.appBuilderRegistered = false;
    const query = sqlFor("SELECT 1 WHERE u = '${param.customer}'", null);
    expect(query).toBe("SELECT 1 WHERE u = 'demo.customer1'' OR ''1''=''1'");
    await datasetFetch('/api/datasets/45/query', { method: 'POST', body: JSON.stringify({ query }) });
    expect(calls[0].url).toBe('/api/datasets/45/query');
  });
});
