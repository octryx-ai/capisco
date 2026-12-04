import { act } from '@testing-library/react';

import { useAppBuilderStore } from '../../../store';
import { extractErrorDetail, formatQueryError } from '../pageQuerySlice';

/**
 * A newly created page query has no SQL yet. It must not run against the
 * database, and if it does run and fails, the user has to see the database's
 * message rather than a bare "HTTP 500".
 */

const setQuery = (sql: string, datasetId: string | number = 7) => {
  act(() => {
    useAppBuilderStore.getState().setPageQueries([{ name: 'query1', datasetId, sql }]);
  });
};

describe('error message of a page query', () => {
  it('takes the database message from the plain text response', () => {
    expect(extractErrorDetail('Query execution failed: ERROR: relation "ruleTable" does not exist')).toBe('ERROR: relation "ruleTable" does not exist');
  });

  it('takes the message from a JSON response', () => {
    expect(extractErrorDetail('{"error":"syntax error at or near \\"FROM\\""}')).toBe('syntax error at or near "FROM"');
  });

  it('reports null when nothing usable comes back', () => {
    expect(extractErrorDetail('')).toBeNull();
    expect(extractErrorDetail('<!DOCTYPE html><html><body>Whitelabel</body></html>')).toBeNull();
  });

  it('shows the database message instead of the HTTP code', () => {
    const message = formatQueryError('query1', 500, 'Query execution failed: ERROR: relation "ruleTable" does not exist');
    expect(message).toBe('Query "query1" failed: ERROR: relation "ruleTable" does not exist');
    expect(message).not.toContain('HTTP');
  });

  it('falls back to the HTTP code only when there is no response body', () => {
    expect(formatQueryError('query1', 500, '')).toBe('Query "query1" failed (HTTP 500).');
  });

  it('names permission and dataset errors', () => {
    expect(formatQueryError('q', 403, '')).toMatch(/no permission/);
    expect(formatQueryError('q', 404, '')).toMatch(/dataset not found/);
  });
});

describe('running a page query', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    (global as any).fetch = fetchMock;
    act(() => {
      useAppBuilderStore.getState().resetPageQueries();
    });
  });

  it('queries nothing without SQL and reports no error', async () => {
    setQuery('   ');

    const rows = await useAppBuilderStore.getState().runPageQuery('query1');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(rows).toEqual([]);
    expect(useAppBuilderStore.getState().queryStates.query1?.error).toBeNull();
  });

  it('reports a missing dataset in plain words', async () => {
    setQuery('SELECT 1', '');

    await useAppBuilderStore.getState().runPageQuery('query1');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAppBuilderStore.getState().queryStates.query1?.error).toMatch(/no dataset selected/);
  });

  it('passes the database message of a 500 through to the user', async () => {
    setQuery('SELECT * FROM ruleTable');
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => 'Query execution failed: ERROR: relation "ruleTable" does not exist'
    });

    await useAppBuilderStore.getState().runPageQuery('query1', { force: true });

    const error = useAppBuilderStore.getState().queryStates.query1?.error as string;
    expect(error).toContain('relation "ruleTable" does not exist');
    expect(error).not.toContain('HTTP 500');
  });
});

describe('independent completion, bounded parallelism and obsolete replies', () => {
  beforeEach(() => {
    useAppBuilderStore.getState().resetPageQueries();
  });
  afterEach(() => {
    useAppBuilderStore.getState().resetPageQueries();
    vi.unstubAllGlobals();
  });
  it('publishes each result immediately while other queries still run and limits active requests to six', async () => {
    const done: Array<(v: any) => void> = [];
    const mock = vi.fn(() => new Promise(resolve => done.push(resolve)));
    vi.stubGlobal('fetch', mock);
    useAppBuilderStore.getState().setPageQueries(Array.from({ length: 7 }, (_, i) => ({ name: 'q' + i, datasetId: 2, sql: 'SELECT ' + i })));
    const all = useAppBuilderStore.getState().runQueriesOnLoad();
    expect(mock).toHaveBeenCalledTimes(6);
    expect(useAppBuilderStore.getState().getQueryState('q6')?.phase).toBe('queued');
    await act(async () => {
      done[0]({ ok: true, json: async () => ({ rows: [{ value: 1 }] }), headers: { get: () => 'synthetic-trace' } });
      await Promise.resolve();
    });
    expect(useAppBuilderStore.getState().getQueryState('q0')?.data).toEqual([{ value: 1 }]);
    expect(useAppBuilderStore.getState().getQueryState('q1')?.isLoading).toBe(true);
    expect(mock).toHaveBeenCalledTimes(7);
    expect(useAppBuilderStore.getState().getQueryState('q0')?.traceId).toBe('synthetic-trace');
    for (let i = 1; i < done.length; i++) done[i]({ ok: true, json: async () => ({ rows: [{ value: i }] }) });
    await all;
  });
  it('starts background queries only after the visible ones have answered', async () => {
    const done: Record<string, (v: any) => void> = {};
    const mock = vi.fn(
      (_url: string, init: any) =>
        new Promise(resolve => {
          done[JSON.parse(init.body).query] = resolve;
        })
    );
    vi.stubGlobal('fetch', mock);
    useAppBuilderStore.getState().setPageQueries([
      { name: 'hidden', datasetId: 2, sql: 'SELECT hidden', background: true },
      { name: 'visible', datasetId: 2, sql: 'SELECT visible' }
    ]);
    const all = useAppBuilderStore.getState().runQueriesOnLoad();
    await act(async () => {
      await Promise.resolve();
    });
    expect(Object.keys(done)).toEqual(['SELECT visible']);
    await act(async () => {
      done['SELECT visible']({ ok: true, json: async () => ({ rows: [{ v: 1 }] }) });
      await new Promise(r => setTimeout(r, 0));
    });
    expect(Object.keys(done)).toEqual(['SELECT visible', 'SELECT hidden']);
    done['SELECT hidden']({ ok: true, json: async () => ({ rows: [{ v: 2 }] }) });
    await all;
    expect(useAppBuilderStore.getState().getQueryState('hidden')?.data).toEqual([{ v: 2 }]);
  });
  it('ignores a late JSON body from an aborted prior filter run', async () => {
    let resolveOld: (v: any) => void;
    const mock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          new Promise(resolve => {
            resolveOld = resolve;
          })
      })
      .mockResolvedValue({ ok: true, json: async () => ({ rows: [{ value: 'new' }] }) });
    vi.stubGlobal('fetch', mock);
    setQuery('SELECT old');
    const old = useAppBuilderStore.getState().runPageQuery('query1');
    await Promise.resolve();
    setQuery('SELECT new');
    await useAppBuilderStore.getState().runPageQuery('query1');
    resolveOld!({ rows: [{ value: 'old' }] });
    await old;
    expect(useAppBuilderStore.getState().getQueryState('query1')?.data).toEqual([{ value: 'new' }]);
  });
  it('deduplicates queued requests and cancels obsolete queued work without fetching it', async () => {
    const done: Array<(v: any) => void> = [];
    const mock = vi.fn(() => new Promise(resolve => done.push(resolve)));
    vi.stubGlobal('fetch', mock);
    useAppBuilderStore.getState().setPageQueries(Array.from({ length: 7 }, (_, i) => ({ name: 'q' + i, datasetId: 2, sql: 'SELECT ' + i })));
    const all = useAppBuilderStore.getState().runQueriesOnLoad();
    const duplicate = useAppBuilderStore.getState().runPageQuery('q6');
    useAppBuilderStore.getState().setPageQueries([]);
    for (const resolve of done) resolve({ ok: true, json: async () => ({ rows: [] }) });
    await all;
    await duplicate;
    expect(mock).toHaveBeenCalledTimes(6);
  });
});

it('honors configurable concurrency and starts the explicit high-priority query first', async () => {
  const store = useAppBuilderStore.getState();
  store.resetPageQueries();
  store.setSettings({ queryConcurrency: '1' });
  const done: Array<(v: any) => void> = [];
  const mock = vi.fn(() => new Promise(resolve => done.push(resolve)));
  vi.stubGlobal('fetch', mock);
  store.setPageQueries([
    { name: 'chart', datasetId: 2, sql: 'SELECT chart', priority: 0 },
    { name: 'kpi', datasetId: 2, sql: 'SELECT kpi', priority: 10 }
  ]);
  try {
    const all = store.runQueriesOnLoad();
    expect(mock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(mock.mock.calls[0][1].body).queryName).toBe('kpi');
    await act(async () => {
      done[0]({ ok: true, json: async () => ({ rows: [{ value: 42 }] }) });
      await Promise.resolve();
    });
    expect(useAppBuilderStore.getState().getQueryState('kpi')?.data).toEqual([{ value: 42 }]);
    expect(mock).toHaveBeenCalledTimes(2);
    done[1]({ ok: true, json: async () => ({ rows: [] }) });
    await all;
  } finally {
    store.resetPageQueries();
    store.setSettings({});
    vi.unstubAllGlobals();
  }
});

describe('configured page-query timeout', () => {
  afterEach(() => {
    useAppBuilderStore.getState().resetPageQueries();
    vi.unstubAllGlobals();
  });
  it.each([undefined, 25000, 0, -1, 1.5])('passes only a positive integer timeout (%s) to the existing backend API', async timeoutMs => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ rows: [{ n: 1 }], columns: ['n'] }) });
    vi.stubGlobal('fetch', fetchMock);
    useAppBuilderStore.getState().resetPageQueries();
    useAppBuilderStore.getState().setPageQueries([{ name: 'timeout', datasetId: 7, sql: 'SELECT 1', timeoutMs }]);
    await useAppBuilderStore.getState().runPageQuery('timeout', { force: true });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    if (timeoutMs === 25000) expect(body.timeoutMs).toBe(25000);
    else expect(body).not.toHaveProperty('timeoutMs');
  });
});
