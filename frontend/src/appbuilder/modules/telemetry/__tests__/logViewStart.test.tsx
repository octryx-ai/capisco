import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../telemetryApi', async (orig) => ({
  ...(await orig<typeof import('../telemetryApi')>()),
  useTelemetryCall: () => ({ call: vi.fn(), ready: false })
}));

import { useLogView } from '../useLogView';

const options = (initialQuery: string) => ({ queryName: 'logs', facetFields: [], defaultRange: '-1h', limit: 100,
  liveSeconds: 5, initialQuery, initialTraceId: '', initialFilters: {}, width: 800 });

describe('useLogView start search', () => {
  it('starts again from the configured search when a page parameter in it changes', () => {
    const { result, rerender } = renderHook(({ q }) => useLogView(options(q)), { initialProps: { q: 'k8s_pod_name:' } });
    expect(result.current.query).toBe('k8s_pod_name:');
    rerender({ q: 'k8s_pod_name:jupyter-ana' });
    expect(result.current.query).toBe('k8s_pod_name:jupyter-ana');
  });

  it('keeps what the person typed while the configured search stays the same', () => {
    const { result, rerender } = renderHook(({ q }) => useLogView(options(q)), { initialProps: { q: 'service:notebook' } });
    result.current.setQuery('severity:error');
    rerender({ q: 'service:notebook' });
    expect(result.current.query).toBe('severity:error');
  });
});
