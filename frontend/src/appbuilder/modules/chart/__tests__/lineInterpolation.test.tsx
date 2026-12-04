import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ChartComponent } from '../ChartComponent';
import { ChartProperties } from '../ChartProperties';
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key: string, opts: any) => opts?.defaultValue || _key, i18n: { resolvedLanguage: 'en', language: 'en' } })
}));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQueryNames: () => [],
  usePageQuery: () => ({
    exists: true,
    data: [
      { x: 'a', v: 2, w: 4 },
      { x: 'b', v: 3, w: 5 }
    ],
    loading: false,
    error: null,
    row: null,
    truncated: false
  })
}));
vi.mock('../../../utils/tenants', () => ({ needsTenants: () => false, useTenants: () => {} }));
vi.mock('../../../services/mappingListCache', () => ({ useMappingItems: () => [] }));
vi.mock('../../../components/common/MappingListPicker', () => ({ MappingListPicker: () => null }));
vi.mock('recharts', () => {
  const frame = ({ children }: any) => <div>{children}</div>;
  const curve =
    (kind: string) =>
    ({ type }: any) => <span data-testid="curve" data-kind={kind} data-curve={type} />;
  return {
    ResponsiveContainer: frame,
    BarChart: frame,
    LineChart: frame,
    AreaChart: frame,
    PieChart: frame,
    ComposedChart: frame,
    Line: curve('line'),
    Area: curve('area'),
    Bar: () => null,
    Pie: () => null,
    Cell: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Label: () => null,
    Customized: () => null
  };
});
const widget = (properties: any) =>
  ({
    id: 'curve-fixture',
    type: 'chart',
    content: 'Observations',
    properties: { queryName: 'observations', xField: 'x', yFields: 'v', chartType: 'line', ...properties }
  }) as any;
it('keeps legacy monotone and applies configured linear to primary, area and secondary lines', () => {
  const view = render(<ChartComponent component={widget({})} editMode={false} />);
  expect(screen.getByTestId('curve')).toHaveAttribute('data-curve', 'monotone');
  view.rerender(<ChartComponent component={widget({ lineInterpolation: 'linear', y2Fields: 'w', y2ChartType: 'line' })} editMode={false} />);
  expect(screen.getAllByTestId('curve')).toHaveLength(2);
  screen.getAllByTestId('curve').forEach(c => expect(c).toHaveAttribute('data-curve', 'linear'));
  view.rerender(<ChartComponent component={widget({ lineInterpolation: 'linear', chartType: 'area' })} editMode={false} />);
  expect(screen.getByTestId('curve')).toHaveAttribute('data-kind', 'area');
  expect(screen.getByTestId('curve')).toHaveAttribute('data-curve', 'linear');
  view.rerender(<ChartComponent component={widget({ lineInterpolation: 'invalid' })} editMode={false} />);
  expect(screen.getByTestId('curve')).toHaveAttribute('data-curve', 'monotone');
});
it('lets the Builder explicitly configure interpolation without rewriting data bindings', () => {
  const update = vi.fn();
  const component = widget({ future: 'retain' });
  render(<ChartProperties component={component} containerId="fixture" onUpdateComponent={update} />);
  fireEvent.change(screen.getByLabelText('Line interpolation'), { target: { value: 'linear' } });
  expect(update).toHaveBeenLastCalledWith(component.id, 'fixture', { properties: { ...component.properties, lineInterpolation: 'linear' } });
});
