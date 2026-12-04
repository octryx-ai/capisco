/**
 * "Time range & filters": what the header publishes for a choice. Protected: the chart grammar the server accepts
 * (TimeWindow.java), the short tokens metric windows read, calendar ranges in Paris across a daylight-saving switch,
 * and the URL round trip (a link reproduces the view, a foreign or broken value never gets in).
 */
import { boundsOf, parsePageFilters, publishedValues, specText, timeValues } from '../model';
import type { PageFiltersDef } from '../model';
import { searchWithState, stateFromSearch } from '../url';

// Thursday 5 November 2026, 10:30 in Paris (CET, UTC+1)
const NOW = Date.UTC(2026, 10, 5, 9, 30, 0);

test('the spec format publishes the chart grammar, the short format the token, both carry bounds for SQL', () => {
  expect(timeValues({ name: 'range' }, '24h', NOW)).toEqual({
    range: 'last 24 hours', 'range.spec': 'last 24 hours', 'range.from': '2026-11-04T09:30:00Z', 'range.to': '2026-11-05T09:30:00Z'
  });
  expect(timeValues({ name: 'range', format: 'short' }, '24h', NOW).range).toBe('24h');
  // a custom range has no short form: grammar text in both formats
  expect(timeValues({ name: 'range', format: 'short' }, '2026-10-01T00:00..2026-10-02T06:00', NOW)).toEqual({
    range: 'between 2026-10-01T00:00 and 2026-10-02T06:00', 'range.spec': 'between 2026-10-01T00:00 and 2026-10-02T06:00',
    'range.from': '2026-09-30T22:00:00Z', 'range.to': '2026-10-02T04:00:00Z'
  });
});

test('calendar ranges start at local midnight in Paris, also across the October clock change', () => {
  // previous month = October: starts in summer time (UTC+2), ends in winter time (UTC+1)
  expect(boundsOf('prevMonth', 'Europe/Paris', NOW)).toEqual({ from: Date.UTC(2026, 8, 30, 22), to: Date.UTC(2026, 9, 31, 23) });
  expect(specText('prevMonth', 'Europe/Paris', NOW)).toBe('between 2026-10-01 and 2026-11-01');
  // last 7 days = from local midnight six days back, like the server's "last 7 days"
  expect(boundsOf('7d', 'Europe/Paris', NOW)!.from).toBe(Date.UTC(2026, 9, 29, 23));
  expect(boundsOf('thisMonth', 'Europe/Paris', NOW)).toEqual({ from: Date.UTC(2026, 9, 31, 23), to: Date.UTC(2026, 10, 30, 23) });
  expect(specText('thisMonth')).toBe('this month');
});

test('the definition is read as an object or as JSON text; nothing configured means no header', () => {
  expect(parsePageFilters({})).toBeNull();
  expect(parsePageFilters({ pageFilters: { filters: [{ name: '' }] } })).toBeNull();
  const def = parsePageFilters({ pageFilters: JSON.stringify({ time: { name: 'bad name!' }, filters: [{ name: ' tenant ' }] }) })!;
  expect(def.time!.name).toBe('range');
  expect(def.filters!.map(f => f.name)).toEqual(['tenant']);
});

const def: PageFiltersDef = {
  time: { name: 'range', format: 'short', ranges: ['15m', '1h', '24h', '7d'] },
  live: { name: 'live', options: ['off', '15s', '1m'] },
  filters: [{ name: 'tenant', type: 'select', optionsSource: 'tenants' }, { name: 'customer', type: 'text' }]
};

test('URL state: a written state reads back the same, other parameters stay', () => {
  const state = { time: '2026-10-01T08:00..2026-10-02T08:00', live: '15s', values: { tenant: '24', customer: 'shop & co' } };
  const search = searchWithState('?case=7&cf.zone=cancel', def, state);
  expect(new URLSearchParams(search).get('case')).toBe('7');
  expect(new URLSearchParams(search).get('cf.zone')).toBe('cancel');
  expect(stateFromSearch(def, search)).toEqual(state);
  // published values of the read state are those of the written one: a link reproduces the view
  expect(publishedValues(def, stateFromSearch(def, search) as any, NOW)).toEqual(publishedValues(def, state, NOW));
  // an empty value leaves the address
  expect(searchWithState(search, def, { ...state, values: { tenant: '', customer: '' } })).not.toMatch(/f\.tenant|f\.customer/);
});

test('URL state: values the header does not offer are not taken', () => {
  const read = stateFromSearch(def, '?f.range=99y&f.live=2s&f.tenant=24');
  expect(read.time).toBeUndefined();
  expect(read.live).toBeUndefined();
  expect(read.values).toEqual({ tenant: '24' });
});
