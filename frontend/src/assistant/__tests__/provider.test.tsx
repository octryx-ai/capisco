import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
const fixture = vi.hoisted(() => ({ user: { username: 'fixture', roles: ['USER'] }, calls: vi.fn() }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: fixture.user }) }));
vi.mock('../api', () => ({ assistantApi: fixture.calls }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { addResourceBundle: () => {}, on: () => {}, off: () => {} } }) }));
vi.mock('../AssistantDrawer', () => ({ default: () => null }));
import { AssistantProvider } from '../AssistantProvider';
import { useAssistant } from '../AssistantState';
import { registerAppBuilderStore } from '../../appbuilder/store/storeRegistry';
function Probe() {
  const a = useAssistant(),
    navigate = useNavigate();
  return (
    <>
      <button onClick={() => a.select('old')}>select old</button>
      <button onClick={() => a.select('new')}>select new</button>
      <button onClick={a.fresh}>fresh</button>
      <button onClick={a.cancel}>stop</button>
      <button onClick={() => a.setIncludeSelection(true)}>include selection</button>
      <button onClick={() => a.setIncludeSelection(false)}>exclude selection</button>
      <span data-testid="included">{String(a.includeSelection)}</span>
      <span data-testid="selection">
        {a.selectionFeedback.selected}:{a.selectionFeedback.approved}:{a.selectionFeedback.reason}
      </span>
      <button onClick={() => navigate('/assistant')}>full</button>
      <span data-testid="context">{a.context.pageId}</span>
      <button onClick={a.openDrawer}>open</button>
      <button onClick={a.refresh}>retry</button>
      <button onClick={() => a.send('Hello')}>send</button>
      <output>
        {a.error || ''}|{a.messages.map((m: any) => m.text).join(',')}
      </output>
    </>
  );
}
const mount = () =>
  render(
    <MemoryRouter>
      <AssistantProvider>
        <Probe />
      </AssistantProvider>
    </MemoryRouter>
  );
beforeEach(() => {
  fixture.calls.mockReset();
});
it('does not retry failed capability requests indefinitely', async () => {
  fixture.calls.mockRejectedValue(new Error('assistant.failed'));
  mount();
  fireEvent.click(screen.getByText('open'));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('assistant.failed'));
  const count = fixture.calls.mock.calls.length;
  await new Promise(r => setTimeout(r, 80));
  expect(fixture.calls.mock.calls.length).toBe(count);
  fireEvent.click(screen.getByText('retry'));
  await waitFor(() => expect(fixture.calls.mock.calls.length).toBeGreaterThan(count));
});
it('stores shared messages after asynchronous run completion', async () => {
  fixture.calls.mockImplementation(async (path: string) => {
    if (path === '/capabilities')
      return {
        enabled: true,
        ready: true,
        allowed: true,
        models: [{ alias: 'default', label: 'Default model', region: 'Gateway' }],
        defaultModel: 'default',
        dataRouteApproved: true,
        dataPolicy: []
      };
    if (path === '/conversations' && fixture.calls.mock.calls.at(-1)?.[1] === 'POST') return { id: 'c', createdAt: new Date().toISOString(), messages: [] };
    if (path === '/conversations') return [];
    if (path.endsWith('/messages')) return { id: 'r', conversationId: 'c', status: 'RUNNING' };
    if (path === '/runs/r') return { id: 'r', status: 'COMPLETED', reply: { role: 'assistant', text: 'Private answer' } };
  });
  mount();
  fireEvent.click(screen.getByText('open'));
  await waitFor(() => expect(fixture.calls).toHaveBeenCalledWith('/capabilities'));
  fireEvent.click(screen.getByText('send'));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Private answer'));
  const sent = fixture.calls.mock.calls.find(c => c[0].endsWith('/messages'))?.[2];
  expect(sent.context).toEqual({ pageId: null, draft: false, filters: {}, selections: [] });
});

it('recovers a transient polling failure without losing the run', async () => {
  let polls = 0;
  fixture.calls.mockImplementation(async (path: string, method: string) => {
    if (path === '/capabilities')
      return {
        enabled: true,
        ready: true,
        allowed: true,
        models: [{ alias: 'default', label: 'Default model', region: 'Gateway' }],
        defaultModel: 'default',
        dataRouteApproved: true,
        dataPolicy: []
      };
    if (path === '/conversations' && method === 'POST') return { id: 'c', createdAt: new Date().toISOString(), messages: [] };
    if (path === '/conversations') return [];
    if (path.endsWith('/messages')) return { id: 'r', conversationId: 'c', status: 'RUNNING' };
    if (path === '/runs/r') {
      if (++polls === 1) throw new Error('assistant.failed');
      return { id: 'r', status: 'COMPLETED', reply: { role: 'assistant', text: 'Recovered answer' } };
    }
  });
  mount();
  fireEvent.click(screen.getByText('open'));
  await waitFor(() => expect(fixture.calls).toHaveBeenCalledWith('/capabilities'));
  fireEvent.click(screen.getByText('send'));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('assistant.pollingInterrupted'));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Recovered answer'), { timeout: 4500 });
  expect(polls).toBe(2);
});

it('blocks send/fresh during history loads and ignores obsolete history responses', async () => {
  let older: (v: any) => void, newer: (v: any) => void;
  fixture.calls.mockImplementation((path: string) =>
    path === '/conversations/old'
      ? new Promise(r => {
          older = r;
        })
      : path === '/conversations/new'
        ? new Promise(r => {
            newer = r;
          })
        : Promise.resolve([])
  );
  mount();
  fireEvent.click(screen.getByText('select old'));
  fireEvent.click(screen.getByText('send'));
  fireEvent.click(screen.getByText('fresh'));
  expect(fixture.calls.mock.calls.some(x => x[0].endsWith('/messages'))).toBe(false);
  fireEvent.click(screen.getByText('select new'));
  await act(async () => newer!({ id: 'new', messages: [{ text: 'new history' }] }));
  await act(async () => older!({ id: 'old', messages: [{ text: 'obsolete history' }] }));
  expect(screen.getByRole('status')).toHaveTextContent('new history');
  expect(screen.getByRole('status')).not.toHaveTextContent('obsolete history');
});
it('preserves a pinned page when the header is used on the full assistant route', async () => {
  (window as any).appBuilderPageId = 7;
  fixture.calls.mockImplementation(async p => (p === '/capabilities' ? { enabled: false, dataPolicy: [] } : []));
  const ui = render(
    <MemoryRouter initialEntries={['/appbuilder/7/view']}>
      <AssistantProvider>
        <Probe />
      </AssistantProvider>
    </MemoryRouter>
  );
  expect(screen.getByTestId('context')).toHaveTextContent('7');
  fireEvent.click(screen.getByText('full'));
  delete (window as any).appBuilderPageId;
  fireEvent.click(screen.getByText('open'));
  expect(screen.getByTestId('context')).toHaveTextContent('7');
  ui.unmount();
});
it('merges a completed cancellation response once even when a poll completes too', async () => {
  let pollResolve: (v: any) => void;
  let cancelResolve: (v: any) => void;
  fixture.calls.mockImplementation(async (path: string, method: string) => {
    if (path === '/capabilities')
      return {
        enabled: true,
        ready: true,
        allowed: true,
        models: [{ alias: 'default', label: 'Default model', region: 'Gateway' }],
        defaultModel: 'default',
        dataRouteApproved: true,
        dataPolicy: []
      };
    if (path === '/conversations') return method === 'POST' ? { id: 'c', messages: [] } : [];
    if (path.endsWith('/messages')) return { id: 'r', status: 'RUNNING' };
    if (path === '/runs/r')
      return new Promise(r => {
        pollResolve = r;
      });
    if (path === '/runs/r/cancel')
      return new Promise(r => {
        cancelResolve = r;
      });
  });
  mount();
  fireEvent.click(screen.getByText('open'));
  await waitFor(() => expect(fixture.calls).toHaveBeenCalledWith('/capabilities'));
  fireEvent.click(screen.getByText('send'));
  await waitFor(() => expect(pollResolve!).toBeDefined());
  fireEvent.click(screen.getByText('stop'));
  const completed = { id: 'r', status: 'COMPLETED', reply: { text: 'racing answer' } };
  await act(async () => cancelResolve!(completed));
  await act(async () => pollResolve!(completed));
  expect(screen.getByRole('status').textContent?.match(/racing answer/g)?.length).toBe(1);
});

it('denies by default and does not fetch or admit conversations for blocked users', async () => {
  fixture.calls.mockImplementation(async p => (p === '/capabilities' ? { enabled: true, allowed: false, models: [], scopeKey: 'denied' } : []));
  mount();
  await waitFor(() => expect(fixture.calls).toHaveBeenCalledWith('/capabilities'));
  fireEvent.click(screen.getByText('open'));
  fireEvent.click(screen.getByText('send'));
  expect(fixture.calls.mock.calls.some(c => c[0] === '/conversations')).toBe(false);
});
it('uses only the selected granted alias and preserves reply model provenance', async () => {
  const model = { alias: 'local', label: 'Local model', region: 'Self-hosted' };
  fixture.calls.mockImplementation(async (p: string, method: string) => {
    if (p === '/capabilities')
      return { enabled: true, ready: true, allowed: true, models: [model], defaultModel: 'local', scopeKey: 'v1', dataRouteApproved: true };
    if (p === '/conversations') return method === 'POST' ? { id: 'c', messages: [] } : [];
    if (p.endsWith('/messages')) return { id: 'r', status: 'RUNNING', model };
    if (p === '/runs/r') return { id: 'r', status: 'COMPLETED', model, reply: { role: 'assistant', text: 'Local fixture answer', model } };
  });
  mount();
  await waitFor(() => expect(fixture.calls).toHaveBeenCalledWith('/capabilities'));
  fireEvent.click(screen.getByText('send'));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Local fixture answer'));
  expect(fixture.calls.mock.calls.find(c => c[0].endsWith('/messages'))?.[2].model).toBe('local');
});

it('tracks membership and invalidates filters before sending, with diagnostics kept off the wire', async () => {
  const w = window as any;
  w.appBuilderPageId = 18;
  w.capiscoSelectedRowOwner = 'grid';
  w.capiscoSelectedRows = [{ id: 'key-1', secret: 'NEVER-SEND' }];
  registerAppBuilderStore({ getState: () => ({ containers: [{ components: [{ id: 'grid', dataset: 2 }] }] }) } as any);
  fixture.calls.mockImplementation(async (p: string, method: string) => {
    if (p === '/capabilities')
      return {
        enabled: true,
        ready: true,
        allowed: true,
        models: [{ alias: 'default' }],
        defaultModel: 'default',
        scopeKey: 'v1',
        dataPolicy: [{ dataset: 'orders', datasetId: 2, keyColumns: ['id'], fields: ['id'] }]
      };
    if (p === '/conversations') return method === 'POST' ? { id: 'c', messages: [] } : [];
    if (p.endsWith('/messages')) return { id: 'r', status: 'COMPLETED' };
  });
  mount();
  await waitFor(() => expect(screen.getByTestId('selection')).toHaveTextContent('1:1:ready'));
  w.capiscoSelectedRows.push({ id: 'key-2', secret: 'NEVER-SEND' });
  act(() => document.dispatchEvent(new CustomEvent('rows-selected')));
  expect(screen.getByTestId('selection')).toHaveTextContent('2:2:ready');
  fireEvent.click(screen.getByText('include selection'));
  act(() => document.dispatchEvent(new CustomEvent('appbuilder-filters-changed')));
  expect(screen.getByTestId('selection')).toHaveTextContent('2:0:stale');
  fireEvent.click(screen.getByText('send'));
  await waitFor(() => expect(fixture.calls.mock.calls.some(c => c[0].endsWith('/messages'))).toBe(true));
  const body = fixture.calls.mock.calls.find(c => c[0].endsWith('/messages'))?.[2];
  expect(body.context.selections).toEqual([]);
  expect(JSON.stringify(body)).not.toMatch(/key-1|key-2|NEVER-SEND|feedback|selectedCount/);
  delete w.appBuilderPageId;
  delete w.capiscoSelectedRows;
  delete w.capiscoSelectedRowOwner;
});

import { registerAssistantContext } from '../context';
it('preserves a module adapter without AG Grid globals and sends only its approved reference', async () => {
  const w = window as any;
  delete w.capiscoSelectedRows;
  delete w.capiscoSelectedRowOwner;
  delete w.appBuilderPageId;
  const remove = registerAssistantContext('refunds', () => ({
    pageId: 15,
    draft: false,
    filters: {},
    selections: [{ dataset: 'refunds', keys: { id: 'refund-ref' } }]
  }));
  fixture.calls.mockImplementation(async (p: string, method: string) => {
    if (p === '/capabilities')
      return {
        enabled: true,
        ready: true,
        allowed: true,
        models: [{ alias: 'default' }],
        defaultModel: 'default',
        dataPolicy: [{ dataset: 'refunds', keyColumns: ['id'], fields: ['id'] }]
      };
    if (p === '/conversations') return method === 'POST' ? { id: 'c', messages: [] } : [];
    if (p.endsWith('/messages')) return { id: 'r', status: 'COMPLETED' };
  });
  try {
    mount();
    await waitFor(() => expect(screen.getByTestId('selection')).toHaveTextContent('0:1:adapter'));
    fireEvent.click(screen.getByText('open'));
    fireEvent.click(screen.getByText('include selection'));
    fireEvent.click(screen.getByText('send'));
    await waitFor(() => expect(fixture.calls.mock.calls.some(c => c[0].endsWith('/messages'))).toBe(true));
    const body = fixture.calls.mock.calls.find(c => c[0].endsWith('/messages'))?.[2];
    expect(body.context.selections).toEqual([{ dataset: 'refunds', keys: { id: 'refund-ref' } }]);
    expect(body.context.pageId).toBe(15);
  } finally {
    remove();
  }
});
it('removes references and disables selection after changing to a model with no record grant', async () => {
  const w = window as any;
  w.appBuilderPageId = 18;
  w.capiscoSelectedRowOwner = 'grid';
  w.capiscoSelectedRows = [{ id: 'selected-key' }];
  registerAppBuilderStore({ getState: () => ({ containers: [{ components: [{ id: 'grid', dataset: 2 }] }] }) } as any);
  fixture.calls.mockImplementation(async (p: string, method: string) => {
    if (p === '/capabilities')
      return {
        enabled: true,
        ready: true,
        allowed: true,
        models: [{ alias: 'default' }, { alias: 'fast' }],
        defaultModel: 'default',
        dataPolicy: [{ dataset: 'orders', datasetId: 2, keyColumns: ['id'], fields: ['id'], allowedModels: ['default'] }]
      };
    if (p === '/conversations') return method === 'POST' ? { id: 'c', messages: [] } : [];
    if (p.endsWith('/messages')) return { id: 'r', status: 'COMPLETED' };
  });
  function Models() {
    const a = useAssistant();
    return <button onClick={() => a.setModel('fast')}>fast model</button>;
  }
  render(
    <MemoryRouter>
      <AssistantProvider>
        <Probe />
        <Models />
      </AssistantProvider>
    </MemoryRouter>
  );
  await waitFor(() => expect(screen.getByTestId('selection')).toHaveTextContent('1:1:ready'));
  fireEvent.click(screen.getByText('include selection'));
  fireEvent.click(screen.getByText('fast model'));
  await waitFor(() => expect(screen.getByTestId('selection')).toHaveTextContent('1:0:modelBlocked'));
  fireEvent.click(screen.getByText('send'));
  await waitFor(() => expect(fixture.calls.mock.calls.some(c => c[0].endsWith('/messages'))).toBe(true));
  const body = fixture.calls.mock.calls.find(c => c[0].endsWith('/messages'))?.[2];
  expect(body.model).toBe('fast');
  expect(JSON.stringify(body)).not.toContain('selected-key');
  delete w.appBuilderPageId;
  delete w.capiscoSelectedRows;
  delete w.capiscoSelectedRowOwner;
});
it('includes a valid new selection by default and respects an explicit opt-out through reselection', async () => {
  const w = window as any;
  w.appBuilderPageId = 18;
  w.capiscoSelectedRowOwner = 'grid';
  w.capiscoSelectedRows = [{ id: 1 }];
  registerAppBuilderStore({ getState: () => ({ containers: [{ components: [{ id: 'grid', dataset: 2 }] }] }) } as any);
  fixture.calls.mockImplementation(async (p: string, method: string) => {
    if (p === '/capabilities')
      return {
        enabled: true,
        ready: true,
        allowed: true,
        models: [{ alias: 'default' }],
        defaultModel: 'default',
        dataPolicy: [{ dataset: 'orders', datasetId: 2, keyColumns: ['id'], fields: ['id'], allowedModels: ['default'] }]
      };
    if (p === '/conversations') return method === 'POST' ? { id: 'c', messages: [] } : [];
    if (p.endsWith('/messages')) return { id: 'r', status: 'COMPLETED' };
  });
  mount();
  await waitFor(() => expect(screen.getByTestId('included')).toHaveTextContent('true'));
  fireEvent.click(screen.getByText('exclude selection'));
  expect(screen.getByTestId('included')).toHaveTextContent('false');
  w.capiscoSelectedRows = [{ id: 2 }];
  act(() => document.dispatchEvent(new CustomEvent('row-selected')));
  expect(screen.getByTestId('included')).toHaveTextContent('false');
  fireEvent.click(screen.getByText('send'));
  await waitFor(() => expect(fixture.calls.mock.calls.some(c => c[0].endsWith('/messages'))).toBe(true));
  expect(fixture.calls.mock.calls.find(c => c[0].endsWith('/messages'))?.[2].context.selections).toEqual([]);
  delete w.appBuilderPageId;
  delete w.capiscoSelectedRows;
  delete w.capiscoSelectedRowOwner;
});

it('pins approved references when maximizing the chat and the source view clears its globals', async () => {
  const w = window as any;
  w.appBuilderPageId = 18;
  w.capiscoSelectedRowOwner = 'grid';
  w.capiscoSelectedRows = [{ id: 1 }];
  registerAppBuilderStore({ getState: () => ({ containers: [{ components: [{ id: 'grid', dataset: 2 }] }] }) } as any);
  fixture.calls.mockImplementation(async (p: string, method: string) => {
    if (p === '/capabilities')
      return {
        enabled: true,
        ready: true,
        allowed: true,
        models: [{ alias: 'default' }],
        defaultModel: 'default',
        dataPolicy: [{ dataset: 'orders', datasetId: 2, keyColumns: ['id'], fields: [], allFields: true, sourceMode: 'PAGE_QUERY', allowedModels: ['default'] }]
      };
    if (p === '/conversations') return method === 'POST' ? { id: 'c', messages: [] } : [];
    if (p.endsWith('/messages')) return { id: 'r', status: 'COMPLETED' };
  });
  function FullPage() {
    const navigate = useNavigate();
    return <button onClick={() => navigate('/assistant')}>maximize fixture</button>;
  }
  render(
    <MemoryRouter initialEntries={['/appbuilder/18/view']}>
      <AssistantProvider>
        <Probe />
        <FullPage />
      </AssistantProvider>
    </MemoryRouter>
  );
  await waitFor(() => expect(screen.getByTestId('included')).toHaveTextContent('true'));
  fireEvent.click(screen.getByText('open'));
  fireEvent.click(screen.getByText('maximize fixture'));
  delete w.appBuilderPageId;
  delete w.capiscoSelectedRowOwner;
  delete w.capiscoSelectedRows;
  act(() => document.dispatchEvent(new CustomEvent('appbuilder-data-changed')));
  expect(screen.getByTestId('included')).toHaveTextContent('true');
  fireEvent.click(screen.getByText('send'));
  await waitFor(() => expect(fixture.calls.mock.calls.some(c => c[0].endsWith('/messages'))).toBe(true));
  const body = fixture.calls.mock.calls.find(c => c[0].endsWith('/messages'))?.[2];
  expect(body.context.pageId).toBe(18);
  expect(body.context.selections).toEqual([{ dataset: 'orders', componentId: 'grid', keys: { id: 1 } }]);
});
