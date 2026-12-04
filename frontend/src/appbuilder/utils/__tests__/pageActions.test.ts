import { executePageAction, resolveActionParams } from '../pageActions';

/** Button server actions: values resolved after parsing, fresh idempotency key, errors keep their key. */
afterEach(() => { delete (window as any).appBuilderActionInputs; delete (window as any).appBuilderPageParams; vi.unstubAllGlobals(); });

describe('resolveActionParams', () => {
  it('resolves inputs and page parameters per value, so typed JSON cannot break the request', () => {
    (window as any).appBuilderActionInputs = { jobParams: '{"scope": "full", "x": "a\\"b"}' };
    (window as any).appBuilderPageParams = { jobId: 'sample' };
    const out = resolveActionParams('{"jobId": "${param.jobId}", "params": "${input.jobParams}", "empty": "${input.none}"}');
    expect(out).toEqual({ jobId: 'sample', params: '{"scope": "full", "x": "a\\"b"}' });
  });
  it('adds a fresh idempotency key per call unless one is given', () => {
    const a = resolveActionParams('{}', null, true).idempotencyKey;
    const b = resolveActionParams('{}', null, true).idempotencyKey;
    expect(a).toBeTruthy();
    expect(a).not.toEqual(b);
    expect(resolveActionParams('{"idempotencyKey":"fixed"}', null, true).idempotencyKey).toBe('fixed');
  });
  it('refuses non-object templates', () => {
    expect(() => resolveActionParams('[1,2]')).toThrow();
  });
});

describe('executePageAction', () => {
  it('posts the page id and params and returns the result', async () => {
    (window as any).appBuilderPageId = 300;
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => '{"runId":"r1","state":"queued"}' });
    vi.stubGlobal('fetch', fetchMock);
    expect(await executePageAction('jobs.start', { jobId: 'sample' })).toEqual({ runId: 'r1', state: 'queued' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/page-actions\/jobs\.start\/execute$/);
    expect(JSON.parse(init.body)).toEqual({ pageId: 300, params: { jobId: 'sample' } });
  });
  it('keeps the server refusal key', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 409, text: async () => '{"error":"pageAction.queuePaused"}' }));
    await expect(executePageAction('jobs.start', {})).rejects.toMatchObject({ key: 'pageAction.queuePaused', status: 409 });
  });
});
