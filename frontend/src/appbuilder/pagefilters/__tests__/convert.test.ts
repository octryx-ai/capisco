/**
 * "Move into the page header": the converter moves a page's filter bar into the page-level definition.
 * Protected: every ${filter.x} and refreshFrom keeps reading the same name and - for every choice the bar offered -
 * the same value; what the header could not reproduce exactly stays a plain select; table filters and list searches
 * stay on their tile.
 */
import { convertFilterBars } from '../convert';
import { publishedValues } from '../model';

// a monitoring page as a page generator writes it (filters as JSON text)
const opts = (values: string[]) => values.map(v => ({ value: v, label: `t:monitor.x.${v}` }));
const monitoringBar = {
  id: 'tm-head-filters',
  type: 'filterbar',
  content: '',
  properties: {
    displayMode: 'fields',
    applyLabel: 't:monitor.apply',
    filters: JSON.stringify([
      {
        name: 'range',
        label: 't:monitor.filter.range',
        type: 'select',
        defaultValue: '24h',
        allowAll: false,
        required: true,
        options: opts(['15m', '1h', '6h', '24h', '7d', '30d'])
      },
      { name: 'tenant', label: 't:monitor.filter.tenant', type: 'select', optionsSource: 'tenants' },
      {
        name: 'live',
        label: 't:monitor.filter.live',
        type: 'select',
        defaultValue: 'off',
        allowAll: false,
        required: true,
        options: opts(['off', '15s', '30s', '1m', '5m'])
      }
    ])
  }
};
const queries = [
  {
    name: 'tmNowRequests',
    kind: 'provider',
    providerId: 'connector.prom-metrics.instant',
    params: { query: 'up', tenant: '${filter.tenant}' },
    refreshFrom: 'live'
  },
  {
    name: 'tmVolume',
    kind: 'provider',
    providerId: 'connector.prom-metrics.range',
    params: { query: 'x[$__range]', range: '${filter.range}', tenant: '${filter.tenant}' },
    refreshFrom: 'live'
  }
];
const containers = [
  { id: 'tm-head', type: 'container', components: [{ id: 'tm-title', type: 'heading', content: 't:monitor.tm.title' }, monitoringBar] },
  {
    id: 'tm-body',
    type: 'container',
    components: [
      { id: 'tm-list', type: 'aggrid', properties: { queryName: 'tmNowRequests' } },
      { id: 'tm-list-search', type: 'filterbar', properties: { displayMode: 'search', filters: '[{"name":"q"}]' } }
    ]
  },
  { id: 'tm-only-bar', type: 'container', components: [{ id: 'second-bar', type: 'filterbar', properties: { filters: '[{"name":"q2","type":"text"}]' } }] }
];

/** What the old bar published for a choice: each filter's chosen value under its name. */
const legacyValues = (choice: Record<string, string>) => choice;

test('the monitoring bar becomes time range, live update and tenant - with the same names', () => {
  const result = convertFilterBars(containers, queries)!;
  expect(result.def.time).toMatchObject({
    name: 'range',
    format: 'short',
    ranges: ['15m', '1h', '6h', '24h', '7d', '30d'],
    defaultValue: '24h',
    custom: false
  });
  expect(result.def.live).toMatchObject({ name: 'live', options: ['off', '15s', '30s', '1m', '5m'], defaultValue: 'off' });
  expect(result.def.filters!.map(f => f.name)).toEqual(['tenant', 'q2']);
  expect(result.def.filters![0]).toMatchObject({ type: 'select', optionsSource: 'tenants', label: 't:monitor.filter.tenant' });
});

test('for every choice the bar offered, the header publishes the same value under the same name', () => {
  const { def } = convertFilterBars(containers, queries)!;
  for (const range of ['15m', '1h', '6h', '24h', '7d', '30d']) {
    for (const live of ['off', '15s', '30s', '1m', '5m']) {
      for (const tenant of ['', '24']) {
        const published = publishedValues(def, { time: range, live, values: { tenant, q2: '' } });
        const before = legacyValues({ range, live, tenant });
        for (const [name, value] of Object.entries(before)) expect(published[name]).toBe(value);
      }
    }
  }
  // the placeholders and refreshFrom of the page's queries all find a value
  const names = queries.flatMap(q => [...JSON.stringify(q.params).matchAll(/\$\{filter\.([^}]+)\}/g)].map(m => m[1]).concat(q.refreshFrom));
  const published = publishedValues(def, { values: {} });
  names.forEach(n => expect(Object.keys(published)).toContain(n));
});

test('the bars leave the layout; a block that held only a bar goes, list searches stay on their tile', () => {
  const result = convertFilterBars(containers, queries)!;
  expect(result.moved.sort()).toEqual(['second-bar', 'tm-head-filters']);
  expect(result.containers.map(c => c.id)).toEqual(['tm-head', 'tm-body']);
  expect(result.containers[0].components.map((w: any) => w.id)).toEqual(['tm-title']);
  expect(result.containers[1].components.map((w: any) => w.id)).toEqual(['tm-list', 'tm-list-search']);
  // the input is not changed (undo works on the old containers)
  expect(containers[0].components).toHaveLength(2);
});

test('a range whose texts the header would write differently stays a select with its own values', () => {
  const bar = {
    id: 'b',
    type: 'filterbar',
    properties: {
      filters: JSON.stringify([
        { name: 'span', type: 'select', required: true, options: ['last 7 days', 'last 1 hour'] },
        { name: 'period', type: 'select', required: true, options: ['last 7 days', 'last 30 days', 'this month'] }
      ])
    }
  };
  const { def } = convertFilterBars([{ id: 'c', components: [bar] }], [])!;
  // "last 1 hour" would come back as "last 1 hours": not taken as the time range
  expect(def.filters!.map(f => f.name)).toEqual(['span']);
  expect(def.time).toMatchObject({ name: 'period', format: 'spec', ranges: ['7d', '30d', 'thisMonth'] });
  expect(publishedValues(def, { time: 'thisMonth', values: {} }).period).toBe('this month');
});

test('a page without a page filter bar has nothing to convert', () => {
  expect(convertFilterBars([{ id: 'c', components: [{ id: 't', type: 'filterbar', properties: { displayMode: 'table' } }] }], [])).toBeNull();
});
