import { categoryColors, formatLabel, markerTime, parseColorMap, safeColor, toEvents } from '../eventModel';

test('labels: amounts with the row currency, plain numbers, text unchanged', () => {
  expect(formatLabel(899, { cur: 'USD' }, { format: 'currency', currencyField: 'cur', locale: 'en-GB' })).toBe('US$899.00');
  expect(formatLabel('1234.5', {}, { format: 'number', decimals: 1, locale: 'en-GB' })).toBe('1,234.5');
  expect(formatLabel('abc', {}, { format: 'currency', currency: 'EUR', locale: 'en-GB' })).toBe('abc');
  expect(formatLabel(null, {}, { format: 'text', locale: 'en-GB' })).toBe('');
});

test('rows without a readable time are skipped and counted; events come out in time order', () => {
  const { events, skipped } = toEvents([{ t: '2026-07-28T10:00:00Z', a: 1 }, { t: 'nonsense' }, { t: '2026-07-27T10:00:00Z', a: 2 }, null],
    { time: 't', label: 'a' }, { format: 'text', locale: 'en-GB' });
  expect(skipped).toBe(2);
  expect(events.map(e => e.label)).toEqual(['2', '1']);
});

test('category colours: inline map (status tokens) first, then the mapping list, then a fixed palette slot', () => {
  const colors = categoryColors(['Blocked', 'Shipped', 'Other'], { Blocked: 'critical' },
    c => (c === 'Shipped' ? { label: 'Dispatched', color: '#2a78d6' } : undefined),
    { critical: '#c02f2f' }, i => ['#111111', '#222222', '#333333'][i]);
  expect(colors.get('Blocked')).toEqual({ color: '#c02f2f', label: 'Blocked' });
  expect(colors.get('Shipped')).toEqual({ color: '#2a78d6', label: 'Dispatched' });
  expect(colors.get('Other')).toEqual({ color: '#333333', label: 'Other' });
});

test('colour values that could break out of a style are refused', () => {
  expect(safeColor('red;background:url(x)')).toBeNull();
  expect(safeColor('#c02f2f')).toBe('#c02f2f');
  expect(parseColorMap('{"a":"#fff","b":""}')).toEqual({ a: '#fff' });
  expect(parseColorMap('{bad')).toEqual({});
});

test('markers read a field of a page query, a page parameter, a fixed value or now', () => {
  const ctx = { now: 42, params: { alert: '2026-07-31T16:24:00Z' }, rows: [{ x: null }, { x: '2026-07-30T00:00:00Z' }],
    queryRow: (name: string) => (name === 'recordContext' ? { due_time: '2026-07-31T16:24:00Z' } : null) };
  expect(markerTime({ source: 'field', field: 'due_time', query: 'recordContext' }, ctx)).toBe(Date.UTC(2026, 6, 31, 16, 24));
  expect(markerTime({ source: 'field', field: 'x' }, ctx)).toBe(Date.UTC(2026, 6, 30));
  expect(markerTime({ source: 'param', param: 'alert' }, ctx)).toBe(Date.UTC(2026, 6, 31, 16, 24));
  expect(markerTime({ source: 'now' }, ctx)).toBe(42);
  expect(markerTime({ source: 'param', param: 'missing' }, ctx)).toBeNull();
});
