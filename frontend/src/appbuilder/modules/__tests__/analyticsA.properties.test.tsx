import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ChartProperties } from '../chart/ChartProperties';
import { GaugeProperties } from '../gauge/GaugeProperties';
import { HeatmapProperties } from '../heatmap/HeatmapProperties';
import { HistogramProperties } from '../histogram/HistogramProperties';
import { GraphProperties } from '../graph/GraphProperties';
import { PivotProperties } from '../pivot/PivotProperties';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o: any = {}) =>
  String(o?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, name) => String(o?.[name] ?? '')) }) }));
vi.mock('../../hooks/usePageData', () => ({ usePageQueryNames: () => [], usePageQuery: () => ({ data: [] }) }));
vi.mock('../../components/common/MappingListPicker', () => ({ MappingListPicker: () => null }));
afterEach(() => window.localStorage.clear());

const panel = (Panel: React.FC<any>, properties: Record<string, any>) => {
  const component = { id: 'w', type: 'x', content: 'Widget', properties: { retained: 'kept', ...properties } };
  const update = vi.fn();
  render(<Panel component={component} containerId="c" onUpdateComponent={update} />);
  const last = () => update.mock.calls.at(-1)![2].properties;
  return { last };
};
/** Collapse an open card / read the summary of a collapsed one. */
const summaryOf = (title: string) => screen.getByRole('button', { name: title });
/** Open a collapsed card the way a user does. */
const open = (title: string) => { if (summaryOf(title).getAttribute('aria-expanded') === 'false') fireEvent.click(summaryOf(title)); };

describe('analytics panels on spec cards write the stored formats unchanged', () => {
  it('chart: chart type, toggles as "true"/"false" strings, margins and height as typed text, limit via the data card', () => {
    const { last } = panel(ChartProperties, { chartType: 'line' });
    fireEvent.click(screen.getByRole('radio', { name: 'Area' }));
    expect(last()).toMatchObject({ chartType: 'area', retained: 'kept' });
    open('Display');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Legend' }));
    expect(last().showLegend).toBe('false');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Stacked' }));
    expect(last().stacked).toBe('true');
    open('Axes');
    fireEvent.change(screen.getByLabelText('Top'), { target: { value: '24' } });
    expect(last().marginTop).toBe('24');
    fireEvent.change(screen.getByLabelText('Chart height'), { target: { value: '320' } });
    expect(last().chartHeight).toBe('320');
    fireEvent.change(screen.getByLabelText('Limit'), { target: { value: '500' } });
    expect(last().dataLimit).toBe('500');
  });

  it('chart: Y2 settings appear only with Y2 fields, interpolation keeps the legacy reading', () => {
    panel(ChartProperties, { chartType: 'bar' });
    expect(screen.queryByLabelText('Title of the right Y axis')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Line interpolation')).not.toBeInTheDocument();
  });

  it('chart: collapsed cards summarise what is set', () => {
    panel(ChartProperties, { chartType: 'line', xField: 'day', yFields: 'total', xAxisLabel: 'Day', chartHeight: '300', showGrid: 'false' });
    fireEvent.click(summaryOf('Fields'));
    expect(summaryOf('Fields')).toHaveAccessibleDescription('Line · day → total');
    expect(summaryOf('Axes')).toHaveAccessibleDescription('Day');
    expect(summaryOf('Display')).toHaveAccessibleDescription('300 px · Legend');
    expect(summaryOf('Colours')).toHaveAccessibleDescription('Palette');
  });

  it('gauge: shared format row and the former loose limit/selection now in the data card, same keys', () => {
    const { last } = panel(GaugeProperties, {});
    expect(screen.getByLabelText('Format')).toHaveValue('decimal');
    fireEvent.change(screen.getByLabelText('Format'), { target: { value: 'integer' } });
    expect(last().format).toBe('integer');
    fireEvent.change(screen.getByLabelText('Decimal places'), { target: { value: '2' } });
    expect(last().decimals).toBe('2');
    fireEvent.change(screen.getByLabelText('Selection from (window variable)'), { target: { value: 'sel' } });
    expect(last().listenTo).toBe('sel');
    expect(screen.getAllByLabelText('Limit')).toHaveLength(1);
  });

  it('heatmap: own query row cap stays properties.rowLimit, aggregation default shown', () => {
    const { last } = panel(HeatmapProperties, {});
    expect(screen.getByLabelText('Aggregation')).toHaveValue('sum');
    fireEvent.change(screen.getByLabelText('Row limit of the query'), { target: { value: '5000' } });
    expect(last()).toMatchObject({ rowLimit: '5000' });
    expect(last().dataLimit).toBeUndefined();
    open('Display');
    fireEvent.click(screen.getByRole('checkbox', { name: /Diverging scale/ }));
    expect(last().diverging).toBe('true');
  });

  it('histogram: group display as segmented control, marker toggle defaults on', () => {
    const { last } = panel(HistogramProperties, {});
    open('Display');
    expect(screen.getByRole('checkbox', { name: 'Marker lines for mean and median' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Overlaid' }));
    expect(last().groupMode).toBe('overlay');
  });

  it('graph: edge fields only for edge lists; the former legend toggle (boolean false) reads as legend filter off', () => {
    const { last } = panel(GraphProperties, { format: 'agtype', legendToggle: false });
    expect(screen.queryByLabelText('Source column')).not.toBeInTheDocument();
    open('Interaction'); open('Display');
    expect(screen.getByRole('checkbox', { name: /Legend chips filter/ })).not.toBeChecked();
    fireEvent.change(screen.getByLabelText('Maximum nodes'), { target: { value: '150' } });
    expect(last().maxNodes).toBe('150');
  });

  it('pivot: measures edited as rows keep unknown keys and stay a JSON string', () => {
    const { last } = panel(PivotProperties, { measures: '[{"field":"amount","agg":"sum","label":"Amount","extra":1}]' });
    fireEvent.change(screen.getAllByLabelText('Label')[0], { target: { value: 'Total' } });
    expect(typeof last().measures).toBe('string');
    expect(JSON.parse(last().measures)).toEqual([{ field: 'amount', agg: 'sum', label: 'Total', extra: 1 }]);
  });
});
