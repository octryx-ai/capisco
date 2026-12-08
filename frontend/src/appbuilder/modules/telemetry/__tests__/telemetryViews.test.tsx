/** Log and trace views: what they ask the provider, how facets filter, and the waterfall of one trace. */
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LogViewComponent } from '../LogViewComponent';
import { TraceViewComponent } from '../TraceViewComponent';
import { useAppBuilderStore } from '../../../store';

const interpolate = (text: string, o: any = {}) => String(text).replace(/\{\{(\w+)\}\}/g, (_m, k) => String(o?.[k] ?? ''));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => interpolate(o?.defaultValue ?? k, o), i18n: { language: 'en' } })
}));

const calls: Array<{ url: string; params: Record<string, any> }> = [];
const answer = (params: Record<string, any>) => {
  switch (params.view) {
    case 'facets':
      return [{ field: 'severity', value: 'ERROR', count: 2 }, { field: 'service', value: 'payment', count: 3 }];
    case 'histogram':
      return [{ time: '2026-12-08T10:00:00Z', severity: 'ERROR', count: 2 }];
    case 'list':
      return [{ trace_id: 't1', time: '2026-12-08T10:00:00Z', service: 'web', name: 'POST /checkout', duration_ms: 120, spans: 3, errors: 1 }];
    case 'trace':
      return [
        { span_id: 's1', parent_span_id: '', service: 'web', name: 'POST /checkout', offset_ms: 0, duration_ms: 120, status: 'Error' },
        { span_id: 's2', parent_span_id: 's1', service: 'payment', name: 'Authorise', offset_ms: 10, duration_ms: 100, status: 'Error',
          attributes: { 'payment.provider': 'cardgate' } }
      ];
    default:
      return [{ time: '2026-12-08T10:00:02Z', severity: 'ERROR', service: 'payment', body: 'Payment timed out',
        trace_id: 't1', span_id: 's2', host: 'pay-1', attributes: { 'order.id': 'ORD-1' }, resource: {} }];
  }
};

beforeEach(() => {
  calls.length = 0;
  (globalThis as any).fetch = vi.fn(async (url: string, init: any) => {
    const body = JSON.parse(init.body);
    calls.push({ url, params: body.params });
    return { ok: true, json: async () => ({ rows: answer(body.params), hasMore: false }) } as any;
  });
  useAppBuilderStore.setState({
    pageQueries: {
      logs: { name: 'logs', kind: 'provider', providerId: 'telemetry.logs', params: { source: 'dataset:otel_logs' } } as any,
      traces: { name: 'traces', kind: 'provider', providerId: 'telemetry.traces', params: { source: 'dataset:otel_traces' } } as any
    }
  } as any);
});
afterEach(cleanup);

it('loads lines, facets and volume of the page query and narrows the search with a facet', async () => {
  render(<LogViewComponent component={{ id: 'lv', type: 'logview', content: 'Logs', properties: { queryName: 'logs', facetFields: 'severity,service', traceLink: '/trace?t={trace_id}' } } as any} editMode={false} />);
  await screen.findByText('Payment timed out');
  expect(calls.map((c) => c.params.view).sort()).toEqual(['facets', 'histogram', 'lines']);
  expect(calls.every((c) => c.url.endsWith('/api/page-providers/telemetry.logs/query') && c.params.source === 'dataset:otel_logs')).toBe(true);

  calls.length = 0;
  fireEvent.click(screen.getByRole('button', { name: /^payment\s*3$/ }));
  await waitFor(() => expect(calls.some((c) => c.params.include === '{"service":["payment"]}')).toBe(true));
  expect((screen.getByLabelText(/^Search, e.g./) as HTMLInputElement).value).toBe('service:payment');

  fireEvent.click(screen.getByText('Payment timed out'));
  expect(screen.getByText('ORD-1')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Open trace' }).getAttribute('href')).toBe('/trace?t=t1');
});

it('runs a typed query only on Enter, with field tokens as filters', async () => {
  render(<LogViewComponent component={{ id: 'lv', type: 'logview', properties: { queryName: 'logs', facetFields: 'severity,service' } } as any} editMode={false} />);
  await screen.findByText('Payment timed out');
  calls.length = 0;
  const input = screen.getByLabelText(/^Search, e.g./) as HTMLInputElement;
  fireEvent.change(input, { target: { value: '-severity:DEBUG "timed out"' } });
  expect(calls).toHaveLength(0);
  fireEvent.keyDown(input, { key: 'Enter' });
  await waitFor(() => expect(calls.some((c) => c.params.view === 'lines' && c.params.q === 'timed out'
    && c.params.exclude === '{"severity":["DEBUG"]}')).toBe(true));
});

it('lists traces and opens one as a waterfall with its spans', async () => {
  render(<TraceViewComponent component={{ id: 'tv', type: 'traceview', properties: { queryName: 'traces' } } as any} editMode={false} />);
  fireEvent.click(await screen.findByText('POST /checkout'));
  await screen.findByText('Authorise');
  expect(calls.find((c) => c.params.view === 'trace')?.params.traceId).toBe('t1');
  expect(screen.getByText('2 errors')).toBeTruthy();
  fireEvent.click(screen.getByText('Authorise'));
  expect(screen.getByText('cardgate')).toBeTruthy();
});
