import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { StatComponent } from '../StatComponent';
import { PageQueryOverrideContext } from '../../../hooks/usePageData';
import { widgetProps } from '../../../components/chartbuilder/widgetProps';
import { buildSpec } from '../../../components/chartbuilder/spec';
import { emptyState } from '../../../components/chartbuilder/state';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue ?? k }) }));

afterEach(cleanup);

/**
 * A conversion rate of 0.00867 on a KPI tile (stat) printed raw. The tile now reads a number format -
 * its own (properties.format, written by the widget editor) or the format of the value's column in a chart answer.
 */
const tile = (properties: Record<string, unknown>, columns?: Array<Record<string, unknown>>) => (
  <PageQueryOverrideContext.Provider
    value={{
      rate: {
        data: [{ conversion_rate: 0.00867 }],
        isLoading: false,
        error: null,
        lastRun: 'now',
        chart: columns ? { columns, range: null, executionTimeMs: 1 } : undefined
      } as any
    }}
  >
    <StatComponent
      component={{ id: 's', type: 'stat', properties: { queryName: 'rate', valueField: 'conversion_rate', label: 'Conversion rate', ...properties } } as any}
      editMode={false}
    />
  </PageQueryOverrideContext.Provider>
);

test('a percent format shows a share as percent', () => {
  render(tile({ format: 'percent:2' }));
  expect(screen.getByText(/^0[.,]87\s?%$/)).toBeTruthy();
});

test('without an own format the chart column format applies; the own format wins', () => {
  const columns = [{ name: 'conversion_rate', role: 'metric', format: 'percent:1' }];
  const { unmount } = render(tile({}, columns));
  expect(screen.getByText(/^0[.,]9\s?%$/)).toBeTruthy();
  unmount();
  render(tile({ format: 'decimal:4' }, columns));
  expect(screen.getByText(/^0[.,]0087$/)).toBeTruthy();
});

test('an SQL tile without format renders as before', () => {
  render(tile({ decimals: '3' }));
  expect(screen.getByText('0.009')).toBeTruthy();
});

test('the builder writes the metric format onto the KPI tile', () => {
  const state = { ...emptyState('45', 'stat', 'kpiRate'), metrics: [{ key: 'm1', metric: 'conversion_rate' }] };
  const fields: any = {
    datasetId: 45,
    name: 'tx',
    chartable: true,
    fields: [],
    metrics: [{ name: 'conversion_rate', label: 'Conversion rate', format: 'percent:2' }]
  };
  const patch = widgetProps(state, buildSpec(state, fields), fields);
  expect(patch).toMatchObject({ type: 'stat', properties: { valueField: 'conversion_rate', format: 'percent:2' } });
});

test('the description is an optional quiet line: none when blank, one cut line with the full text on hover when set', () => {
  const blank = render(tile({ description: '   ' }));
  const label = screen.getByText('Conversion rate');
  // the element after the label is the value row, not a whitespace-only description line
  expect(label.nextElementSibling?.textContent?.trim()).not.toBe('');
  blank.unmount();
  render(tile({ description: 'Last 30 days' }));
  const line = screen.getByText('Last 30 days');
  expect(line).toHaveAttribute('title', 'Last 30 days');
  expect(line).toHaveStyle({ whiteSpace: 'nowrap', textOverflow: 'ellipsis' });
});
