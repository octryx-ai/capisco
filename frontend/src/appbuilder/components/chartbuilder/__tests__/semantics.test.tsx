import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useAppBuilderStore } from '../../../store';
import { WidgetEditorDialog } from '../../widgeteditor/WidgetEditorDialog';
import { SemanticsDialog } from '../semantics/SemanticsDialog';
import { insertAt, nameFromLabel, wrapAggregate } from '../semantics/expression';

const auth = vi.hoisted(() => ({ admin: true }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: any) => String(o?.defaultValue || key).replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => String(o?.[k] ?? '')),
    i18n: { language: 'en' }
  })
}));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ hasRole: (r: string) => auth.admin && r === 'ADMIN' }) }));
vi.mock('../RowsGrid', () => ({ RowsGrid: () => <div data-testid="grid" /> }));

const builderFields = {
  datasetId: 45,
  name: 'orders',
  chartable: true,
  defaultTimeColumn: 'created_at',
  dialect: 'CLICKHOUSE',
  fields: [
    {
      name: 'created_at',
      label: 'Received',
      type: 'time',
      personal: false,
      usage: { dimension: false, timeAxis: true, filterOps: ['between'], aggregates: ['min', 'max', 'count'] }
    },
    {
      name: 'zone',
      label: 'Zone',
      type: 'text',
      personal: false,
      usage: { dimension: true, timeAxis: false, filterOps: ['=', 'in'], aggregates: ['count', 'count_distinct'] }
    }
  ],
  metrics: [{ name: 'cancellations', label: 'Cancellations', format: 'integer' }],
  capabilities: { grains: ['day'] }
};

const semantics = (extra: any = {}) => ({
  datasetId: 45,
  name: 'Orders',
  defaultTimeColumn: 'created_at',
  chartable: true,
  fields: [
    { name: 'created_at', label: 'Received', type: 'time', personal: false, decision: 'NONE' },
    { name: 'zone', label: 'Zone', type: 'text', personal: false, decision: null },
    { name: 'amount_eur', label: 'Amount', type: 'number', personal: false, decision: 'NONE' },
    { name: 'customer_hash', label: 'Customer', type: 'text', personal: true, personalSource: 'privacy', decision: 'FULL' },
    { name: 'mobile_phone', label: 'Mobile', type: 'text', personal: true, personalSource: 'suggested', decision: null, suggestion: 'PHONE' }
  ],
  metrics: [
    { name: 'cancellations', label: 'Cancellations', expression: "count(*, zone = 'cancel')", format: 'integer', valid: true },
    { name: 'purchases', label: 'Purchases', expression: 'count(*)', format: 'integer', valid: true }
  ],
  columns: [
    { name: 'created_at', label: 'Received', dataType: 'DateTime64(3)', type: 'time', typeSet: false, format: null, active: true, usable: true },
    { name: 'zone', label: 'Zone', dataType: 'String', type: 'text', typeSet: false, format: null, active: true, usable: true },
    { name: 'amount_eur', label: 'Amount', dataType: 'Decimal(18,2)', type: 'number', typeSet: false, format: null, active: true, usable: true },
    { name: 'customer_hash', label: 'Customer', dataType: 'String', type: 'text', typeSet: false, format: null, active: true, usable: true },
    { name: 'mobile_phone', label: 'Mobile', dataType: 'String', type: 'text', typeSet: false, format: null, active: true, usable: true },
    { name: 'raw_payload', label: null, dataType: 'String', type: 'text', typeSet: false, format: null, active: false, usable: true }
  ],
  ...extra
});
const privacy = {
  dataSourceIds: [7],
  personal: [{ name: 'customer_hash', maskType: 'FULL' }],
  notPersonal: ['created_at', 'amount_eur'],
  undecided: [
    { name: 'zone', suggestion: null },
    { name: 'mobile_phone', suggestion: 'PHONE' }
  ],
  markedOnDataset: [],
  decideAt: '/api/privacy/fields',
  tables: ['sales.orders']
};

type Call = { url: string; method: string; body: any };
let calls: Call[] = [];
const json = (body: any, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });

/** The semantics endpoints as the server answers them; the check refuses an unfinished condition and sum over text. */
const server = (overrides: (c: Call) => any = () => undefined) =>
  vi.fn(async (url: string, init?: any) => {
    const call: Call = { url: String(url), method: init?.method || 'GET', body: init?.body ? JSON.parse(init.body) : undefined };
    calls.push(call);
    const own = overrides(call);
    if (own) return own;
    if (call.url.includes('/chart/datasets/45/fields')) return json(builderFields);
    if (call.url.endsWith('/semantics/privacy')) return json(privacy);
    if (call.url.endsWith('/semantics/metrics/validate')) {
      const expr = String(call.body.expression || '');
      const problems: any = {};
      if (!call.body.name) problems.name = 'Give the metric a name.';
      if (/=\s*$/.test(expr) || /\(\s*$/.test(expr)) problems.expression = "The metric expression was refused: expected a value, got 'end'.";
      else if (/sum\(zone\)/.test(expr)) problems.expression = 'sum(zone): sum needs a number field.';
      else if (!expr) problems.expression = 'The metric has no expression.';
      const valid = Object.keys(problems).length === 0;
      return json({
        valid,
        problems,
        fields: valid && expr.includes('zone') ? ['zone'] : [],
        metrics: [],
        personal: [],
        breaks: [],
        sample: valid && call.body.sample ? { value: 1234, timeColumn: 'created_at', range: call.body.range, executionTimeMs: 12 } : null,
        sampleError: null
      });
    }
    if (call.url.endsWith('/semantics/discover')) return json({ added: ['priority_flag'], privacy });
    if (call.url.includes('/semantics/metrics/') && call.method === 'DELETE') return json({ deleted: 'cancellations' });
    if (call.url.endsWith('/semantics') && call.method === 'PUT') return json(semantics());
    if (call.url.endsWith('/semantics')) return json(semantics());
    return json({}, 404);
  });

beforeEach(() => {
  calls = [];
  auth.admin = true;
  (window as any).appBuilderPageId = 7;
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
  delete (window as any).appBuilderPageId;
  vi.unstubAllGlobals();
});

const openBuilder = () => {
  const component: any = { id: 'w1', type: 'chart', content: 'Cancellations', dataset: '45', properties: { chartType: 'line' } };
  render(<WidgetEditorDialog component={component} containerId="c1" onUpdateComponent={vi.fn()} datasets={[{ id: 45, name: 'orders' }]} onClose={vi.fn()} />);
};

test('administrators see create metric / set up dataset in the tile editor; others see none of it', async () => {
  vi.stubGlobal('fetch', server());
  auth.admin = false;
  openBuilder();
  await waitFor(() => expect(calls.some(c => c.url.includes('/chart/datasets/45/fields'))).toBe(true));
  expect(screen.queryByRole('button', { name: /Create metric/ })).toBeNull();
  expect(screen.queryByRole('button', { name: /Set up dataset/ })).toBeNull();
  cleanup();

  auth.admin = true;
  openBuilder();
  await waitFor(() => expect(screen.getByRole('button', { name: /Set up dataset/ })).toBeTruthy());
  // "Create metric" opens the semantics window on a new metric
  fireEvent.click(screen.getByRole('button', { name: /Create metric/ }));
  await waitFor(() => expect(screen.getByRole('heading', { name: /Dataset semantics/ })).toBeTruthy());
  expect(screen.getByRole('tab', { name: 'Metrics' }).getAttribute('aria-selected')).toBe('true');
});

test('metric form: live check with the server, helper writes into the expression, sample value, save', async () => {
  const fetchMock = server();
  vi.stubGlobal('fetch', fetchMock);
  const onChanged = vi.fn();
  render(<SemanticsDialog datasetId={45} view={{ tab: 'metrics', metric: null }} onClose={vi.fn()} onChanged={onChanged} />);
  await waitFor(() => expect(screen.getByLabelText('Expression')).toBeTruthy());

  // label proposes the name
  fireEvent.change(screen.getByLabelText('Label'), { target: { value: 'Cancellation rate review' } });
  expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe('cancellation_rate_review');

  // an unfinished expression: the server's reason is shown, save stays off
  const area = screen.getByLabelText('Expression') as HTMLTextAreaElement;
  fireEvent.change(area, { target: { value: 'count(*, zone = ' } });
  await waitFor(() => expect(screen.getByText(/expected a value/)).toBeTruthy(), { timeout: 2000 });
  expect((screen.getByRole('button', { name: 'Create metric' }) as HTMLButtonElement).disabled).toBe(true);
  expect(area.getAttribute('aria-invalid')).toBe('true');
  const check = calls.filter(c => c.url.endsWith('/metrics/validate')).pop()!;
  expect(check.body).toMatchObject({ name: 'cancellation_rate_review', expression: 'count(*, zone = ', sample: false });

  // the helper: an example, then a field inserted at the caret
  fireEvent.click(screen.getByRole('button', { name: "Use example count(*, zone = 'cancel')" }));
  expect(area.value).toBe("count(*, zone = 'cancel')");
  area.setSelectionRange(area.value.length, area.value.length);
  fireEvent.click(screen.getByRole('button', { name: '/' }));
  fireEvent.click(screen.getByRole('button', { name: 'count' }));
  expect(area.value).toBe("count(*, zone = 'cancel') / count(*)");
  await waitFor(() => expect(screen.getByText(/The expression is valid/)).toBeTruthy(), { timeout: 2000 });
  expect(screen.getByText('zone', { selector: '.apb-sem-ok code' })).toBeTruthy();

  // personal fields carry a lock in the picker
  const picker = screen.getAllByRole('list', { name: 'Fields' })[0];
  expect(within(picker).getByText('Customer').closest('button')!.querySelector('svg')).toBeTruthy();

  // sample value
  fireEvent.change(screen.getByLabelText('Period of the sample'), { target: { value: 'last 30 days' } });
  fireEvent.click(screen.getByRole('button', { name: /Calculate value/ }));
  await waitFor(() => expect(screen.getByText('1,234')).toBeTruthy());
  const sampleCall = calls.filter(c => c.url.endsWith('/metrics/validate')).pop()!;
  expect(sampleCall.body).toMatchObject({ sample: true, range: 'last 30 days' });

  // save = PUT with this one metric; the builder is told
  fireEvent.change(screen.getByLabelText('Format'), { target: { value: 'percent' } });
  await waitFor(() => expect((screen.getByRole('button', { name: 'Create metric' }) as HTMLButtonElement).disabled).toBe(false), { timeout: 2000 });
  fireEvent.click(screen.getByRole('button', { name: 'Create metric' }));
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
  const put = calls.find(c => c.method === 'PUT')!;
  expect(put.url).toMatch(/\/api\/datasets\/45\/semantics$/);
  expect(put.body).toEqual({
    metrics: [
      {
        name: 'cancellation_rate_review',
        label: 'Cancellation rate review',
        expression: "count(*, zone = 'cancel') / count(*)",
        format: 'percent',
        description: ''
      }
    ]
  });
});

test('editing a metric keeps its name; the other metrics are offered, itself is not', async () => {
  vi.stubGlobal('fetch', server());
  render(<SemanticsDialog datasetId={45} view={{ tab: 'metrics', metric: 'cancellations' }} onClose={vi.fn()} />);
  await waitFor(() => expect((screen.getByLabelText('Expression') as HTMLTextAreaElement).value).toBe("count(*, zone = 'cancel')"));
  expect((screen.getByLabelText(/^Name/) as HTMLInputElement).readOnly).toBe(true);
  const helper = screen.getByRole('complementary', { name: 'Expression helper' });
  expect(within(helper).getByRole('button', { name: /Purchases/ })).toBeTruthy();
  expect(within(helper).queryByRole('button', { name: /Cancellations/ })).toBeNull();
  expect(screen.getByRole('button', { name: 'Save metric' })).toBeTruthy();
});

test('dataset setup: discover, privacy shown and linked (never edited), field changes saved', async () => {
  vi.stubGlobal('fetch', server());
  const onChanged = vi.fn();
  render(<SemanticsDialog datasetId={45} view={{ tab: 'fields' }} onClose={vi.fn()} onChanged={onChanged} />);
  await waitFor(() => expect(screen.getByRole('table')).toBeTruthy());

  // privacy as decided elsewhere
  const row = (name: string) => screen.getByText(name, { selector: 'th code' }).closest('tr') as HTMLElement;
  expect(within(row('customer_hash')).getByText(/Personal · FULL/)).toBeTruthy();
  expect(within(row('mobile_phone')).getByText(/looks like PHONE - only counted/)).toBeTruthy();
  expect(within(row('amount_eur')).getByText('Not personal')).toBeTruthy();
  expect(within(row('raw_payload')).getByText(/inactive/)).toBeTruthy();
  expect(within(row('customer_hash')).queryByRole('combobox', { name: /privacy|mask/i })).toBeNull();
  const link = screen.getByRole('link', { name: /Privacy decisions/ }) as HTMLAnchorElement;
  expect(link.getAttribute('href')).toBe('/system/personal-data?dataSource=7&table=sales.orders');
  expect(link.getAttribute('target')).toBe('_blank');

  // filter: undecided only
  fireEvent.click(screen.getByRole('button', { name: /Undecided \(2\)/ }));
  expect(screen.queryByText('customer_hash', { selector: 'th code' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /All \(6\)/ }));

  // discover
  fireEvent.click(screen.getByRole('button', { name: /Discover fields/ }));
  await waitFor(() => expect(screen.getByText(/1 new fields taken over: priority_flag/)).toBeTruthy());
  expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/api/datasets/45/semantics/discover'))).toBe(true);
  expect(onChanged).toHaveBeenCalledTimes(1);

  // edits: label, type, active; discover waits while there are unsaved changes
  fireEvent.change(screen.getByLabelText('Label of zone'), { target: { value: 'Decision zone' } });
  fireEvent.change(screen.getByLabelText('Type of amount_eur'), { target: { value: 'text' } });
  fireEvent.click(screen.getByLabelText('raw_payload usable in charts'));
  expect((screen.getByRole('button', { name: /Discover fields/ }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Save fields' }));
  await waitFor(() => expect(screen.getByText(/Saved\./)).toBeTruthy());
  const put = calls.find(c => c.method === 'PUT')!;
  expect(put.body).toEqual({
    fields: [
      { name: 'zone', label: 'Decision zone' },
      { name: 'amount_eur', type: 'text' },
      { name: 'raw_payload', active: true }
    ]
  });
  expect(onChanged).toHaveBeenCalledTimes(2);
});

test('expression helpers: insert at the caret with spacing, aggregate around a selection, names from labels', () => {
  expect(insertAt('cancellations', 13, 13, '/')).toEqual({ text: 'cancellations/', caret: 14 });
  expect(insertAt('cancellations /', 15, 15, 'purchases')).toEqual({ text: 'cancellations /purchases', caret: 24 });
  expect(insertAt('count(*)', 8, 8, 'cancellations').text).toBe('count(*) cancellations');
  expect(wrapAggregate('amount_eur', 0, 10, 'sum')).toEqual({ text: 'sum(amount_eur)', caret: 15 });
  expect(wrapAggregate('', 0, 0, 'avg')).toEqual({ text: 'avg()', caret: 4 });
  expect(wrapAggregate('', 0, 0, 'count').text).toBe('count(*)');
  expect(nameFromLabel('Käufe über 100 €')).toBe('kaeufe_ueber_100');
  expect(nameFromLabel('2FA Rate')).toBe('m_2fa_rate');
});

test('metric delete shows the charts of published pages that use it; deleting stays possible', async () => {
  vi.stubGlobal(
    'fetch',
    server(c =>
      c.url.endsWith('/semantics/metrics/cancellations/usage')
        ? json({
            datasetId: 45,
            metric: 'cancellations',
            scanned: true,
            usages: [
              { pageId: 264, pageName: 'Sales overview', slug: 'sales-wall', query: 'wallCurve' },
              { pageId: 301, pageName: 'Cancellations', slug: 'cancellations', query: 'cancellationsPerDay' }
            ]
          })
        : c.url.endsWith('/semantics/metrics/purchases/usage')
          ? json({ datasetId: 45, metric: 'purchases', scanned: true, usages: [] })
          : undefined
    )
  );
  // the metric form of the semantics window (the tile editor opens it): delete asks first and names the users
  render(<SemanticsDialog datasetId={45} view={{ tab: 'metrics', metric: 'cancellations' }} onClose={vi.fn()} />);
  await waitFor(() => expect((screen.getByLabelText('Expression') as HTMLTextAreaElement).value).toBe("count(*, zone = 'cancel')"));
  fireEvent.click(screen.getByRole('button', { name: /Delete metric/ }));
  const ask = screen.getByRole('group', { name: /Delete "cancellations"/ });
  await waitFor(() => expect(within(ask).getByText(/Charts on published pages use this metric \(2\)/)).toBeTruthy());
  expect(within(ask).getByText('Sales overview (page 264) · query wallCurve')).toBeTruthy();
  expect(calls.some(c => c.method === 'GET' && c.url.endsWith('/api/datasets/45/semantics/metrics/cancellations/usage'))).toBe(true);
  fireEvent.click(within(ask).getByRole('button', { name: 'Delete anyway' }));
  await waitFor(() => expect(calls.some(c => c.method === 'DELETE' && c.url.endsWith('/api/datasets/45/semantics/metrics/cancellations'))).toBe(true));
});
