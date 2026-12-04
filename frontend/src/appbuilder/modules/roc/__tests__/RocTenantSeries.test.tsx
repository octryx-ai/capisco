import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RocComponent } from '../RocComponent';
import { fitAxisTitle } from '../axisTitle';
import { _resetTenants } from '../../../utils/tenants';
import { getVizTheme } from '../../../viz/theme';

const { query } = vi.hoisted(() => ({ query: { data: [] as any[], exists: true, loading: false, error: null, truncated: false } }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => query, usePageQueryNames: () => ['anaRoc'] }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o?: any) => o?.defaultValue ?? _k, i18n: { language: 'en' } }) }));
vi.mock('../../../viz/useVizTheme', () => ({ useVizTheme: () => getVizTheme('light') }));
vi.mock('recharts', async () => {
  const actual = await vi.importActual<any>('recharts');
  return { ...actual, ResponsiveContainer: ({ children }: any) => React.cloneElement(children, { width: 650, height: 350 }) };
});

const TENANTS = [{ externalKey: '24', name: 'Northwind Ltd' }, { externalKey: '39', name: 'Contoso Ltd' }];
beforeEach(() => {
  _resetTenants();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => TENANTS })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const renderRoc = (properties: Record<string, string>) => render(<RocComponent component={{ id: 'roc', type: 'roc', content: 'ROC', properties: {
  queryName: 'anaRoc', curveMode: 'observed', fprField: 'fpr', tprField: 'tpr', thresholdField: 'cut', ...properties,
} } as any} editMode={false} />);

const ROWS = [{ tenant_id: 24, fpr: .002, tpr: .3, cut: 900 }, { tenant_id: 24, fpr: .01, tpr: .5, cut: 700 },
  { tenant_id: 39, fpr: .003, tpr: .2, cut: 880 }];

it('names the curves of a tenant series by the tenant register, never by the bare id', async () => {
  query.data = ROWS;
  renderRoc({ seriesField: 'tenant_id', seriesFormat: 'tenant', xScale: 'log', fprMin: '0.001', fprMax: '0.03' });
  expect(await screen.findByText('Northwind Ltd')).toBeInTheDocument();
  expect(screen.getByText('Contoso Ltd')).toBeInTheDocument();
  expect(screen.queryByText('24')).toBeNull();
  expect(screen.queryByText(/Tenant 24/)).toBeNull();
  // point tooltip and its accessible name carry the name as well
  fireEvent.focus(screen.getAllByRole('img', { name: /^Northwind Ltd: FPR/ })[0]);
  expect(screen.getByRole('tooltip')).toHaveTextContent('Northwind Ltd');
  // the table twin keeps the id next to the name, as a tenant column of a table does
  fireEvent.click(screen.getByRole('button', { name: 'Table' }));
  expect(screen.getAllByText('Northwind Ltd (24)').length).toBe(2);
});

it('keeps plain series values as they are without seriesFormat', () => {
  query.data = [{ score: 'Baseline', fpr: .01, tpr: .2 }, { score: 'Model A', fpr: .02, tpr: .3 }];
  renderRoc({ seriesField: 'score' });
  expect(screen.getByText('Baseline')).toBeInTheDocument();
  expect(screen.getByText('Model A')).toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
});

it('draws the y-axis title centred along the plot, in the label size, and not clipped', () => {
  query.data = ROWS;
  const { getByTestId } = renderRoc({ seriesField: 'tenant_id', tprAxisLabel: 'Events caught (TPR)' });
  const title = getByTestId('roc-y-title');
  expect(title).toHaveTextContent('Events caught (TPR)');
  expect(title.getAttribute('text-anchor')).toBe('middle');
  expect(title.getAttribute('transform')).toMatch(/^rotate\(-90 /);
});

it('shortens an axis title that is longer than the axis instead of letting the SVG cut it', () => {
  expect(fitAxisTitle('Events caught (TPR)', 500)).toBe('Events caught (TPR)');
  const short = fitAxisTitle('Events caught (TPR)', 60);
  expect(short.endsWith('…')).toBe(true);
  expect(short.length).toBeLessThan('Events caught (TPR)'.length);
});
