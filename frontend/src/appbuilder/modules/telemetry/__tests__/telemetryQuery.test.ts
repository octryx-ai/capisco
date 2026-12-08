import { parseQuery, suggest, toggleToken, withoutFields } from '../queryLanguage';
import { legendClick, parseThresholds, reduceAll, stepFor, toSeries, toneOf } from '../seriesModel';
import { statPoints } from '../StatComponent';
import { formatValue, valueTicks } from '../timeScale';
import { tokenOfBounds, zoomedOut, boundsOf } from '../../../pagefilters/model';

describe('query language', () => {
  it('reads filters, exclusions, quoted text, trace and duration', () => {
    expect(parseQuery('service:payment -host:"pay 1" level:ERROR "timed out" retry trace:t1 duration>1.5s')).toEqual({
      text: 'timed out retry', include: { service: ['payment'], severity: ['ERROR'] }, exclude: { host: ['pay 1'] },
      traceId: 't1', minDurationMs: 1500
    });
    expect(parseQuery('attr.http.route:/books/{id}').include).toEqual({ 'attr.http.route': ['/books/{id}'] });
  });

  it('toggles a token on and off and swaps include for exclude', () => {
    const on = toggleToken('timeout', 'service', 'payment');
    expect(on).toBe('timeout service:payment');
    expect(toggleToken(on, 'service', 'payment')).toBe('timeout');
    expect(toggleToken(on, 'service', 'payment', true)).toBe('timeout -service:payment');
    expect(toggleToken('', 'host', 'a b')).toBe('host:"a b"');
    expect(withoutFields('service:a x severity:ERROR', ['severity'])).toBe('service:a x');
  });

  it('suggests fields, then values with counts', () => {
    const values = () => [{ value: 'payment', count: 3 }, { value: 'web', count: 9 }];
    expect(suggest('ser', 3, ['severity', 'service'], values).items.map((i) => i.insert)).toEqual(['service:']);
    const v = suggest('x -service:pa', 13, ['service'], values);
    expect(v.replaceFrom).toBe(2);
    expect(v.items).toEqual([{ insert: '-service:payment ', label: 'payment', detail: '3' }]);
  });
});

describe('series model', () => {
  const rows = [
    { time: '2026-12-08T10:00:00Z', service: 'web', calls: 10, errors: 1 },
    { time: '2026-12-08T10:01:00Z', service: 'web', calls: 30, errors: 0 },
    { time: '2026-12-08T10:00:00Z', service: 'payment', calls: 10, errors: 4 }
  ];

  it('groups long rows into series per name with sorted buckets', () => {
    const { series, times } = toSeries(rows, { time: 'time', series: 'service', value: 'calls' }, ['#111', '#222', '#333']);
    expect(series.map((s) => s.key)).toEqual(['payment', 'web']);
    expect(times).toHaveLength(2);
    expect(reduceAll(series, 'sum')).toBe(50);
    expect(new Set(series.map((s) => s.color)).size).toBe(2);
  });

  it('computes a share of two sums for a stat', () => {
    const s = statPoints(rows, 'time', 'errors/calls');
    expect(s.ratio).toBe(10);
    expect([...s.points.values()]).toEqual([25, 0]);
  });

  it('reads thresholds, tones and legend clicks', () => {
    const th = parseThresholds('5:warning, 10:critical, x');
    expect(th).toHaveLength(2);
    expect([toneOf(1, th), toneOf(5, th), toneOf(12, th)]).toEqual(['ok', 'warning', 'critical']);
    const all = ['a', 'b', 'c'];
    const only = legendClick(new Set(), all, 'a', false);
    expect([...only]).toEqual(['b', 'c']);
    expect(legendClick(only, all, 'a', false).size).toBe(0);
    expect([...legendClick(new Set(), all, 'b', true)]).toEqual(['b']);
  });

  it('picks round steps and formats values in their unit', () => {
    expect(stepFor(0, 86_400_000, 800)).toBe('15m');
    expect(stepFor(0, 3_600_000, 800)).toBe('1m');
    expect(formatValue(12.345, 'percent')).toBe('12.3 %');
    expect(formatValue(1500, 'short')).toBe('1.5k');
    expect(formatValue(850, 'ms')).toBe('850 ms');
    expect(formatValue(2048, 'bytes')).toBe('2 kB');
    expect(valueTicks(0, 7)).toEqual([0, 2, 4, 6, 8]);
    expect([0.005, 0.01, 0.015].map((v) => formatValue(v, 'reqps'))).toEqual(['0.005 req/s', '0.01 req/s', '0.015 req/s']);
    expect(valueTicks(0, 0)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
});

describe('page time range from a chart', () => {
  const time = { name: 'range', timeZone: 'UTC' };
  it('turns a dragged range into a custom token and zooms out around it', () => {
    const from = Date.UTC(2026, 11, 8, 17, 40, 20), to = Date.UTC(2026, 11, 8, 17, 41, 5);
    const token = tokenOfBounds(time, from, to);
    expect(token).toBe('2026-12-08T17:40..2026-12-08T17:42');
    const wider = boundsOf(zoomedOut(time, token, Date.UTC(2026, 11, 9)), 'UTC')!;
    expect([new Date(wider.from).toISOString(), new Date(wider.to).toISOString()])
      .toEqual(['2026-12-08T17:39:00.000Z', '2026-12-08T17:43:00.000Z']);
  });
});
