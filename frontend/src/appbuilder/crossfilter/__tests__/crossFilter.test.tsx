/**
 * Page cross-filtering: a click on a value filters the other widgets of the page.
 *
 * What is protected here: the click becomes the right page filter (field, value, a time bucket as a range), the same
 * click takes it away again, the strip removes one or all, the URL carries the filters both ways, a chart query on
 * the same dataset receives them automatically (never its own, never ignored fields), the chart query sends them as
 * page values and reruns on them, a filter bar does not wipe them, Alt+click still drills.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_k: string, o?: any) => String(o?.defaultValue ?? _k).replace(/\{\{(\w+)\}\}/g, (_m: string, k: string) => String(o?.[k] ?? '')),
    i18n: { language: 'de' }
  })
}));
vi.mock('../../utils/tenants', () => ({ useTenants: () => true, tenantOptions: () => [], tenantError: () => null }));

import { useAppBuilderStore } from '../../store';
import {
  bucketRange,
  chartCrossValues,
  describeRange,
  filterValues,
  fromSearch,
  pointFilters,
  pointIntent,
  receiveSettings,
  searchWith,
  templateCrossFields,
  toggle,
  filtersOnQuery
} from '../model';
import type { CrossFilter } from '../model';
import { getCrossFilters, resetCrossFilters, setCrossFilters, effectivePointClick } from '../state';
import { CrossFilterStrip } from '../CrossFilterStrip';
import { CrossFilterHost } from '../CrossFilterHost';
import { CrossFilterMarker } from '../CrossFilterMarker';
import { chartValuesOf } from '../../chartquery/chartQueryBindings';
import { statementOf, triggersOf } from '../../store/slices/pageQuerySlice';
import { CHART_POINT_EVENT } from '../../modules/chart/pointClick';
import { FilterBarComponent } from '../../modules/filterbar/FilterBarComponent';
import { builderCrossFilter, chartQueryDef, crossFilterProps } from '../../components/chartbuilder/apply';
import { emptyState } from '../../components/chartbuilder/state';

const byCustomer = {
  name: 'byCustomer',
  kind: 'chart',
  datasetId: 45,
  sql: '',
  chart: {
    version: 1,
    metrics: [{ metric: 'cancellations' }],
    x: { column: 'customer' },
    groupBy: ['country'],
    crossFilter: true,
    seriesLimit: { count: 5, rest: 'other', otherLabel: 'Other' }
  }
} as any;
const perDay = {
  name: 'perDay',
  kind: 'chart',
  datasetId: 45,
  sql: '',
  chart: { version: 1, metrics: [{ metric: 'cancellations' }], x: { column: 'event_ts', grain: 'day' }, crossFilter: true }
} as any;
const oldChart = { name: 'oldChart', kind: 'chart', datasetId: 45, sql: '', chart: { version: 1, metrics: [{ metric: 'cancellations' }] } } as any;
const sqlList = {
  name: 'tickets',
  kind: 'sql',
  datasetId: 3,
  sql: "SELECT * FROM tickets WHERE ('${filter.cf.customer}' = '' OR customer = '${filter.cf.customer}')"
} as any;

const widget = (id: string, type: string, properties: Record<string, any>, content = '') => ({
  id,
  type,
  content,
  properties,
  gridX: 0,
  gridY: 0,
  gridWidth: 6,
  gridHeight: 4
});
const page = (props: { customerChart?: Record<string, any>; dayChart?: Record<string, any> } = {}) => ({
  settings: { crossFilter: 'on' },
  pageQueries: { byCustomer, perDay, oldChart, tickets: sqlList } as any,
  containers: [
    {
      id: 'c1',
      layoutType: 'absolute-grid',
      components: [
        widget('w-customer', 'chart', { queryName: 'byCustomer', ...(props.customerChart || {}) }, 'Cancellations by customer'),
        widget('w-day', 'chart', { queryName: 'perDay', ...(props.dayChart || {}) }, 'Cancellations per day'),
        widget('w-tickets', 'aggrid', { queryName: 'tickets', crossFilterEmit: 'fields', crossFilterFields: 'customer' }, 'Tickets')
      ]
    }
  ] as any,
  queryStates: {
    byCustomer: {
      data: [],
      isLoading: false,
      error: null,
      chart: {
        columns: [
          { name: 'customer', role: 'x', label: 'Customer' },
          { name: 'country', role: 'group', label: 'Country' }
        ],
        range: null,
        executionTimeMs: 1
      }
    },
    perDay: {
      data: [],
      isLoading: false,
      error: null,
      chart: {
        columns: [{ name: 'event_ts', role: 'x', label: 'Received' }],
        range: null,
        executionTimeMs: 1,
        crossFilter: { applied: ['customer'], ignored: [] }
      }
    }
  } as any
});

const customerFilter = (value = 'shop-alpha'): CrossFilter => ({ field: 'customer', value, sourceId: 'w-customer', sourceQuery: 'byCustomer', range: null });

beforeEach(() => {
  resetCrossFilters();
  (window as any).appBuilderPageFilters = {};
  window.history.replaceState(null, '', '/appbuilder/7/view');
  useAppBuilderStore.setState(page() as any);
});

describe('a click becomes page filters', () => {
  it('sends x and the clicked series of a chart query, skips the Top-N rest', () => {
    const f = pointFilters({ componentId: 'w-customer', queryName: 'byCustomer', point: { x: 'shop-alpha', groups: { country: 'DE' } } }, {}, byCustomer);
    expect(f.map(x => [x.field, x.value])).toEqual([
      ['customer', 'shop-alpha'],
      ['country', 'DE']
    ]);
    expect(f[0]).toMatchObject({ sourceId: 'w-customer', sourceQuery: 'byCustomer' });
    const rest = pointFilters({ componentId: 'w-customer', queryName: 'byCustomer', point: { x: 'Other', groups: { country: 'Other' } } }, {}, byCustomer);
    expect(rest).toEqual([]);
  });

  it('a time x is its bucket as a range text, with the bounds for SQL', () => {
    const [f] = pointFilters({ componentId: 'w-day', queryName: 'perDay', point: { x: '2026-11-01T00:00:00', groups: {} } }, {}, perDay);
    expect(f.value).toBe('between 2026-11-01T00:00:00 and 2026-11-02T00:00:00');
    expect(filterValues([f])).toEqual({ 'cf.event_ts': f.value, 'cf.event_ts.from': '2026-11-01T00:00:00', 'cf.event_ts.to': '2026-11-02T00:00:00' });
    expect(bucketRange('2026-01-01T00:00:00', 'month')).toEqual({ from: '2026-01-01T00:00:00', to: '2026-02-01T00:00:00' });
    expect(bucketRange('2026-11-01T14:00:00', 'hour')?.to).toBe('2026-11-01T15:00:00');
    expect(bucketRange('2026-10-01T00:00:00', 'quarter')?.to).toBe('2027-01-01T00:00:00');
    // The date follows the UI language (English: day/month/year); an explicit locale wins.
    expect(describeRange({ from: '2026-11-01T00:00:00', to: '2026-11-02T00:00:00' })).toBe('01/11/2026');
    expect(describeRange({ from: '2026-11-01T00:00:00', to: '2026-11-02T00:00:00' }, 'fr-FR')).toBe('01/11/2026');
    expect(describeRange({ from: '2026-10-01T00:00:00', to: '2027-01-01T00:00:00' })).toBe('Q4 2026');
  });

  it('emit settings: off sends nothing, named fields come from x, groups or the plotted row', () => {
    const detail = { componentId: 'w', queryName: 'byCustomer', point: { x: 'shop-alpha', groups: { country: 'DE' } }, row: { zone: 'cancel' } };
    expect(pointFilters(detail, { crossFilterEmit: 'off' }, byCustomer)).toEqual([]);
    expect(pointFilters(detail, { crossFilterEmit: 'fields', crossFilterFields: 'country, zone' }, byCustomer).map(f => f.field)).toEqual(['country', 'zone']);
  });

  it('the same value again takes it away, another value of the field replaces it', () => {
    const a = toggle([], [customerFilter()]);
    expect(a).toHaveLength(1);
    expect(toggle(a, [customerFilter('shop-beta')]).map(f => f.value)).toEqual(['shop-beta']);
    expect(toggle(a, [customerFilter()])).toEqual([]);
  });

  it('the click intent: nothing set + page on = cross-filter; explicit drill stays; page off = nothing', () => {
    expect(pointIntent({}, true)).toBe('crossfilter');
    expect(pointIntent({ pointClick: 'drill' }, true)).toBe('drill');
    expect(pointIntent({ crossFilterEmit: 'off' }, true)).toBe('');
    expect(pointIntent({}, false)).toBe('');
    expect(pointIntent({ pointClick: 'crossfilter' }, false)).toBe('');
    expect(effectivePointClick({})).toBe('crossfilter');
  });
});

describe('the host', () => {
  it('turns a point event into a page filter, toggles it, and Alt+click drills instead', () => {
    render(<CrossFilterHost />);
    const point = {
      version: 1,
      componentId: 'w-customer',
      pageId: 7,
      queryName: 'byCustomer',
      intent: 'crossfilter',
      point: { x: 'shop-alpha', groups: {} },
      row: {}
    };
    const changed = vi.fn();
    document.addEventListener('appbuilder-filters-changed', changed);
    act(() => {
      document.dispatchEvent(new CustomEvent(CHART_POINT_EVENT, { detail: point }));
    });
    expect(getCrossFilters().map(f => [f.field, f.value])).toEqual([['customer', 'shop-alpha']]);
    expect((window as any).appBuilderPageFilters['cf.customer']).toBe('shop-alpha');
    expect(window.location.search).toBe('?cf.customer=shop-alpha');
    expect(changed).toHaveBeenCalledTimes(1);

    act(() => {
      document.dispatchEvent(new CustomEvent(CHART_POINT_EVENT, { detail: point }));
    });
    expect(getCrossFilters()).toEqual([]);
    expect(window.location.search).toBe('');

    const drills: any[] = [];
    const onDrill = (e: Event) => {
      if ((e as CustomEvent).detail.intent === 'drill') drills.push((e as CustomEvent).detail);
    };
    document.addEventListener(CHART_POINT_EVENT, onDrill);
    act(() => {
      fireEvent.click(document.body, { altKey: true });
      document.dispatchEvent(new CustomEvent(CHART_POINT_EVENT, { detail: point }));
    });
    expect(drills).toHaveLength(1);
    expect(getCrossFilters()).toEqual([]);
    document.removeEventListener(CHART_POINT_EVENT, onDrill);
    document.removeEventListener('appbuilder-filters-changed', changed);
  });

  it('a table row of a widget that emits named fields filters, the cleared selection takes it away', () => {
    render(<CrossFilterHost />);
    act(() => {
      document.dispatchEvent(new CustomEvent('row-selected', { detail: { data: { customer: 'shop-gamma', id: 4 }, componentId: 'w-tickets' } }));
    });
    expect(getCrossFilters()).toMatchObject([{ field: 'customer', value: 'shop-gamma', sourceId: 'w-tickets', sourceQuery: 'tickets' }]);
    act(() => {
      document.dispatchEvent(new CustomEvent('row-selected', { detail: { data: null, componentId: 'w-tickets' } }));
    });
    expect(getCrossFilters()).toEqual([]);
  });

  it('restores the filters of a shared URL and finds the widget they come from', () => {
    window.history.replaceState(
      null,
      '',
      '/appbuilder/7/view?ticket=4&cf.customer=shop-alpha&cf.event_ts=between%202026-11-01T00:00:00%20and%202026-11-02T00:00:00'
    );
    render(<CrossFilterHost />);
    expect(getCrossFilters()).toMatchObject([
      { field: 'customer', value: 'shop-alpha', sourceId: 'w-customer', sourceQuery: 'byCustomer' },
      { field: 'event_ts', sourceId: 'w-day', range: { from: '2026-11-01T00:00:00', to: '2026-11-02T00:00:00' } }
    ]);
    expect((window as any).appBuilderPageFilters['cf.event_ts.from']).toBe('2026-11-01T00:00:00');
  });
});

describe('URL', () => {
  it('round trip: other parameters stay, cf.* are replaced', () => {
    const search = searchWith('?ticket=4&cf.zone=cancel', [customerFilter()]);
    expect(search).toBe('?ticket=4&cf.customer=shop-alpha');
    expect(fromSearch(search)).toEqual([{ field: 'customer', value: 'shop-alpha', range: null }]);
    expect(fromSearch('?cf.a%20b=1&cf.x=&cf.ok=1')).toEqual([{ field: 'ok', value: '1', range: null }]);
  });
});

describe('receiving', () => {
  const filters: CrossFilter[] = [
    customerFilter(),
    { field: 'country', value: 'DE', sourceId: 'w-customer', sourceQuery: 'byCustomer', range: null },
    { field: 'zone', value: 'cancel', sourceId: 'w-x', sourceQuery: 'other', range: null }
  ];

  it('a chart query on the same dataset receives every filter it did not set itself', () => {
    expect(chartCrossValues(perDay, filters, receiveSettings({}))).toEqual({ 'cf.customer': 'shop-alpha', 'cf.country': 'DE', 'cf.zone': 'cancel' });
    expect(chartCrossValues(byCustomer, filters, receiveSettings({}))).toEqual({ 'cf.zone': 'cancel' });
  });

  it('ignore list, field mapping, switched off, not opted in', () => {
    expect(chartCrossValues(perDay, filters, receiveSettings({ crossFilterIgnore: 'country,zone', crossFilterMap: 'customer=customer_name' }))).toEqual({
      'cf.customer_name': 'shop-alpha'
    });
    expect(chartCrossValues(perDay, filters, receiveSettings({ crossFilterReceive: 'off' }))).toEqual({});
    expect(chartCrossValues(oldChart, filters, receiveSettings({}))).toEqual({});
  });

  it('SQL receives what its text reads; the marker follows the server answer for a chart query', () => {
    expect(templateCrossFields(sqlList.sql)).toEqual(['customer']);
    expect(filtersOnQuery(sqlList, filters, receiveSettings({}), sqlList.sql).map(f => f.field)).toEqual(['customer']);
    expect(filtersOnQuery(perDay, filters, receiveSettings({}), '', ['customer']).map(f => f.field)).toEqual(['customer']);
  });

  it('the chart query sends them as page values and reruns on them', () => {
    useAppBuilderStore.setState(page({ dayChart: { crossFilterIgnore: 'zone' } }) as any);
    setCrossFilters(filters, { url: false, silent: true });
    expect(chartValuesOf(perDay)).toEqual({ 'cf.customer': 'shop-alpha', 'cf.country': 'DE' });
    expect(JSON.parse(statementOf(perDay))[3]).toMatchObject({ 'cf.customer': 'shop-alpha' });
    expect(triggersOf(perDay)).toContain('filters');
    expect(triggersOf(oldChart)).not.toContain('filters');
    useAppBuilderStore.setState({ settings: {} } as any);
    expect(chartValuesOf(perDay)).toEqual({});
  });
});

describe('strip and marker', () => {
  it('shows source, field and value; removes one (keyboard too) or all', () => {
    setCrossFilters(
      [
        customerFilter(),
        {
          field: 'event_ts',
          value: 'between 2026-11-01T00:00:00 and 2026-11-02T00:00:00',
          sourceId: 'w-day',
          sourceQuery: 'perDay',
          range: { from: '2026-11-01T00:00:00', to: '2026-11-02T00:00:00' }
        },
        { field: 'country', value: 'DE', sourceId: 'w-customer', sourceQuery: 'byCustomer', range: null }
      ],
      { url: false, silent: true }
    );
    render(<CrossFilterStrip />);
    expect(screen.getByRole('region', { name: 'Cross-filters of this page' })).toBeTruthy();
    expect(screen.getByText('Cancellations by customer')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove filter Customer = shop-alpha' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove filter Received = 01.11.2026' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Customer = shop-alpha' }));
    expect(getCrossFilters().map(f => f.field)).toEqual(['event_ts', 'country']);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Remove filter Country = DE' }), { key: 'Delete' });
    expect(getCrossFilters().map(f => f.field)).toEqual(['event_ts']);

    act(() => {
      setCrossFilters([customerFilter(), { field: 'country', value: 'DE', sourceId: 'w-customer', sourceQuery: 'byCustomer', range: null }]);
    });
    fireEvent.click(screen.getByRole('button', { name: 'remove all' }));
    expect(getCrossFilters()).toEqual([]);
    expect(window.location.search).toBe('');
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('nothing at all while the page does not cross-filter', () => {
    useAppBuilderStore.setState({ settings: {} } as any);
    setCrossFilters([customerFilter()], { url: false, silent: true });
    const { container } = render(
      <>
        <CrossFilterStrip />
        <CrossFilterMarker componentId="w-day" queryName="perDay" />
      </>
    );
    expect(container.innerHTML).toBe('');
  });

  it('receiving tiles say "filtered", the source tile says "choice", an unrelated tile nothing', () => {
    setCrossFilters([customerFilter()], { url: false, silent: true });
    render(
      <>
        <div data-testid="day">
          <CrossFilterMarker componentId="w-day" queryName="perDay" />
        </div>
        <div data-testid="customer">
          <CrossFilterMarker componentId="w-customer" queryName="byCustomer" />
        </div>
        <div data-testid="old">
          <CrossFilterMarker componentId="w-old" queryName="oldChart" />
        </div>
      </>
    );
    expect(screen.getByTestId('day').textContent).toBe('filtered');
    expect(screen.getByTestId('day').querySelector('[role="note"]')?.getAttribute('aria-label')).toBe('Filtered by: Customer = shop-alpha');
    expect(screen.getByTestId('customer').textContent).toBe('choice');
    expect(screen.getByTestId('old').textContent).toBe('');
  });
});

describe('the filter bar keeps the cross-filters', () => {
  it('applying its own values does not wipe cf.*', () => {
    (window as any).appBuilderPageFilters = { 'cf.customer': 'shop-alpha' };
    render(
      <FilterBarComponent
        component={
          {
            id: 'fb',
            type: 'filterbar',
            properties: { filters: JSON.stringify([{ name: 'zone', label: 'Zone', type: 'select', options: ['cancel'], defaultValue: 'cancel' }]) }
          } as any
        }
        editMode={false}
      />
    );
    expect((window as any).appBuilderPageFilters).toEqual({ 'cf.customer': 'shop-alpha', zone: 'cancel' });
  });
});

describe('chart builder, step Interaction', () => {
  const built = { spec: { version: 1, metrics: [{ metric: 'cancellations' }], x: { column: 'customer' } }, params: {} } as any;

  it('a built chart takes the page cross-filters unless receiving is switched off', () => {
    const state = emptyState('45', 'bar', 'byCustomer');
    expect(chartQueryDef(state, built).chart?.crossFilter).toBe(true);
    state.interaction.crossFilter = { emit: '', fields: [], receive: 'off', ignore: [], map: '' };
    expect(chartQueryDef(state, built).chart?.crossFilter).toBe(false);
  });

  it('the widget settings go out as crossFilter* properties and come back the same', () => {
    const cf = { emit: 'fields' as const, fields: ['customer', 'country'], receive: '' as const, ignore: ['zone'], map: 'customer_name = customer' };
    const props = crossFilterProps(cf);
    expect(props).toEqual({
      crossFilterEmit: 'fields',
      crossFilterFields: 'customer,country',
      crossFilterReceive: '',
      crossFilterIgnore: 'zone',
      crossFilterMap: 'customer_name = customer'
    });
    expect(builderCrossFilter(props)).toEqual(cf);
    expect(receiveSettings(props).map).toEqual({ customer_name: 'customer' });
  });
});
