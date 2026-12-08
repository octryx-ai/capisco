import { attributePairs, groupFacets, highlight, histogramBars, severityTone, toggleFilter } from '../logModel';
import { criticalPath, durationText, placeSpans, serviceColor, serviceColors } from '../traceModel';
import { windowOf } from '../useLogView';

describe('log model', () => {
  it('reads severities of every common spelling', () => {
    expect(severityTone('ERROR')).toBe('critical');
    expect(severityTone('fatal')).toBe('critical');
    expect(severityTone('Warning')).toBe('warning');
    expect(severityTone('INFO')).toBe('info');
    expect(severityTone('DEBUG')).toBe('muted');
  });

  it('highlights every case-insensitive match and nothing for an empty search', () => {
    expect(highlight('Payment timed out, TIMED again', 'timed')).toEqual([
      { text: 'Payment ', hit: false }, { text: 'timed', hit: true }, { text: ' out, ', hit: false },
      { text: 'TIMED', hit: true }, { text: ' again', hit: false }
    ]);
    expect(highlight('abc', '  ')).toEqual([{ text: 'abc', hit: false }]);
  });

  it('groups facets in the configured order and stacks the histogram most severe first', () => {
    const facets = groupFacets([
      { field: 'service', value: 'payment', count: 4 }, { field: 'severity', value: 'ERROR', count: 2 }
    ], ['severity', 'service', 'host']);
    expect(facets.map((f) => f.field)).toEqual(['severity', 'service', 'host']);
    expect(facets[2].values).toEqual([]);
    const bars = histogramBars([
      { time: '2026-12-08T10:01:00Z', severity: 'INFO', count: 5 },
      { time: '2026-12-08T10:00:00Z', severity: 'INFO', count: 3 },
      { time: '2026-12-08T10:00:00Z', severity: 'ERROR', count: 1 }
    ]);
    expect(bars.map((b) => b.total)).toEqual([4, 5]);
    expect(bars[0].parts.map((p) => p.severity)).toEqual(['ERROR', 'INFO']);
  });

  it('toggles filters and reads attribute maps from JSON or objects', () => {
    expect(toggleFilter({}, 'service', 'web')).toEqual({ service: ['web'] });
    expect(toggleFilter({ service: ['web'] }, 'service', 'web')).toEqual({});
    expect(attributePairs('{"b":"2","a":1}')).toEqual([['a', '1'], ['b', '2']]);
    expect(attributePairs('not json')).toEqual([]);
  });

  it('turns a relative range into a window ending now', () => {
    expect(windowOf('-15m', 1_000_000_000)).toEqual({ from: 1_000_000_000 - 900_000, to: 1_000_000_000 });
    expect(windowOf({ from: 1, to: 2 })).toEqual({ from: 1, to: 2 });
  });
});

describe('trace model', () => {
  const rows = [
    { span_id: 'c', parent_span_id: 'a', service: 'payment', name: 'Authorise', offset_ms: 10, duration_ms: 100 },
    { span_id: 'a', parent_span_id: '', service: 'web', name: 'POST /checkout', offset_ms: 0, duration_ms: 120 },
    { span_id: 'b', parent_span_id: 'a', service: 'inventory', name: 'Reserve', offset_ms: 2, duration_ms: 5 },
    { span_id: 'd', parent_span_id: 'c', service: 'payment', name: 'POST cardgate', offset_ms: 12, duration_ms: 95 },
    { span_id: 'x', parent_span_id: 'gone', service: 'shipping', name: 'Orphan', offset_ms: 50, duration_ms: 1 }
  ];

  it('orders spans as a tree with depths; a span whose parent is missing becomes a root', () => {
    const placed = placeSpans(rows);
    expect(placed.map((s) => `${s.span_id}:${s.depth}`)).toEqual(['a:0', 'b:1', 'c:1', 'd:2', 'x:0']);
  });

  it('follows the child that ends last for the critical path', () => {
    const path = criticalPath(placeSpans(rows));
    expect([...path].sort()).toEqual(['a', 'c', 'd', 'x']);
  });

  it('formats durations and keeps service colours stable', () => {
    expect(durationText(0.25)).toBe('250 µs');
    expect(durationText(4.21)).toBe('4.2 ms');
    expect(durationText(2500)).toBe('2.50 s');
    expect(serviceColor('payment')).toBe(serviceColor('payment'));
    const colors = serviceColors(['web', 'checkout', 'payment', 'web']);
    expect(new Set(colors.values()).size).toBe(3);
  });
});
