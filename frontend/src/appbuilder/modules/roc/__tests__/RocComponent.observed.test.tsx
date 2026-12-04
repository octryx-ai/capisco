import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RocComponent } from '../RocComponent';
import { RocProperties } from '../RocProperties';
import { getVizTheme } from '../../../viz/theme';

const { query } = vi.hoisted(() => ({ query: { data: [] as any[], exists: true, loading: false, error: null, truncated: false } }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => query, usePageQueryNames: () => ['native'] }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o?: any) => o?.defaultValue ?? _k, i18n: { language: 'en' } }) }));
vi.mock('../../../viz/useVizTheme', () => ({ useVizTheme: () => getVizTheme('light') }));
vi.mock('recharts', async () => {
  const actual = await vi.importActual<any>('recharts');
  return { ...actual, ResponsiveContainer: ({ children }: any) => React.cloneElement(children, { width: 650, height: 350 }) };
});
afterEach(cleanup);
const renderRoc = (properties: Record<string, string> = {}) =>
  render(
    <RocComponent
      component={
        {
          id: 'roc',
          type: 'roc',
          content: 'Native ROC',
          properties: {
            queryName: 'native',
            curveMode: 'observed',
            fprField: 'fpr',
            tprField: 'tpr',
            seriesField: 'score',
            thresholdField: 'cut',
            ...properties
          }
        } as any
      }
      editMode={false}
    />
  );
it('draws every native duplicate point in three groups and shows only its own tooltip counts', () => {
  query.data = [
    { score: 'Baseline', fpr: 0.01, tpr: 0.2, cut: 200.12345, hits: 2 },
    { score: 'Baseline', fpr: 0.01, tpr: 0.5, cut: 150, hits: 5 },
    { score: 'Model D', fpr: 0.03, tpr: 0.4, cut: 100, hits: 4 },
    { score: 'Model A', fpr: 0, tpr: 0.1, cut: 90, hits: 1 }
  ];
  const { container } = renderRoc({ tooltipFields: '[{"field":"hits","label":"Hits","format":"integer"}]' });
  expect(container.querySelectorAll('circle[role="img"]')).toHaveLength(4);
  expect(container.querySelectorAll('.recharts-reference-dot')).toHaveLength(0);
  expect(screen.queryByText(/AUC \d/)).toBeNull();
  fireEvent.focus(screen.getByRole('img', { name: /Baseline: FPR 1.*TPR 50/ }));
  expect(screen.getByText('Hits: 5')).toBeVisible();
  expect(screen.getByRole('tooltip')).toBeVisible();
  expect(screen.queryByText('Hits: 2')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Table' }));
  expect(screen.getAllByRole('row')).toHaveLength(5);
  expect(screen.getByText('200.12345')).toBeInTheDocument();
});
it('log zero omission is explicit and the table keeps zero points; singleton remains valid', () => {
  query.data = [
    { score: 'Baseline', fpr: 0, tpr: 0.2, cut: 999 },
    { score: 'Baseline', fpr: 0.005, tpr: 0.5, cut: 200 }
  ];
  const { container } = renderRoc({ xScale: 'log', fprMax: '.01' });
  expect(container.querySelectorAll('circle[role="img"]')).toHaveLength(1);
  expect(screen.getByText(/FPR=0 points omitted.*1/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Table' }));
  expect(screen.getAllByRole('row')).toHaveLength(3);
});
it('legacy raw users keep AUC and sample behaviour', () => {
  query.data = [
    { label: 1, value: 3 },
    { label: 0, value: 1 }
  ];
  renderRoc({ curveMode: 'legacy', fprField: '', tprField: '', labelField: 'label', scoreField: 'value' });
  expect(screen.getAllByText(/AUC 1/)[0]).toBeInTheDocument();
});
it('structured editor stores geometry, log zoom and tooltip field settings', () => {
  const updates = vi.fn();
  let component: any = { id: 'roc', type: 'roc', properties: { curveMode: 'observed' } };
  const ui = render(<RocProperties component={component} containerId="c" onUpdateComponent={updates} />);
  fireEvent.change(screen.getByLabelText('Point geometry'), { target: { value: 'stepBefore' } });
  expect(updates.mock.calls.at(-1)?.[2].properties.pointGeometry).toBe('stepBefore');
  fireEvent.click(screen.getByRole('button', { name: 'Add field' }));
  component = { ...component, ...updates.mock.calls.at(-1)?.[2] };
  ui.rerender(<RocProperties component={component} containerId="c" onUpdateComponent={updates} />);
  fireEvent.change(screen.getByLabelText('Source field'), { target: { value: 'coverage' } });
  expect(JSON.parse(updates.mock.calls.at(-1)?.[2].properties.tooltipFields)[0].field).toBe('coverage');
});
it.each(['stepAfter', 'stepBefore'])('renders axis-aligned native steps (%s), not smoothed segments', pointGeometry => {
  query.data = [
    { score: 'Baseline', fpr: 0, tpr: 0.1 },
    { score: 'Baseline', fpr: 0.1, tpr: 0.4 },
    { score: 'Baseline', fpr: 0.1, tpr: 0.6 },
    { score: 'Baseline', fpr: 0.2, tpr: 0.7 }
  ];
  const { container } = renderRoc({ pointGeometry });
  const d = container.querySelector('.recharts-line-curve')!.getAttribute('d')!;
  expect(d).not.toMatch(/[CQST]/);
  const vertices = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  for (let i = 2; i < vertices.length; i += 2) {
    expect(vertices[i] === vertices[i - 2] || vertices[i + 1] === vertices[i - 1]).toBe(true);
  }
  expect(container.querySelectorAll('circle[role="img"]')).toHaveLength(4);
});
it('rejects invalid rates visibly and never fills empty observed editor data with fabricated samples', () => {
  query.data = [{ score: 'Baseline', fpr: 2, tpr: 0.3 }];
  const ui = renderRoc();
  expect(screen.getByText(/Invalid rates outside/)).toBeInTheDocument();
  ui.unmount();
  query.data = [];
  render(
    <RocComponent
      component={{ id: 'roc', type: 'roc', properties: { curveMode: 'observed', queryName: 'native', fprField: 'fpr', tprField: 'tpr' } } as any}
      editMode
    />
  );
  expect(screen.getByText(/No observed points/)).toBeInTheDocument();
  expect(screen.queryByText(/Sample data/)).toBeNull();
});
it('source refresh removes an old point tooltip and native cut precision survives the table twin', () => {
  query.data = [{ score: 'Baseline', fpr: 0.01, tpr: 0.5, cut: 200.12345 }];
  const ui = renderRoc();
  fireEvent.focus(screen.getByRole('img', { name: /Baseline:/ }));
  expect(screen.getByText(/Native cut: 200.12345/)).toBeVisible();
  query.data = [{ score: 'Baseline', fpr: 0.02, tpr: 0.6, cut: 180 }];
  ui.rerender(
    <RocComponent
      component={
        {
          id: 'roc',
          type: 'roc',
          properties: { curveMode: 'observed', queryName: 'native', fprField: 'fpr', tprField: 'tpr', thresholdField: 'cut', seriesField: 'score' }
        } as any
      }
      editMode={false}
    />
  );
  expect(screen.queryByText(/Native cut: 200.12345/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Table' }));
  expect(screen.getByText('180')).toBeInTheDocument();
});
it('retains observed geometry, log range and tooltip metadata through structured-editor JSON reload', () => {
  const updates = vi.fn();
  const component: any = {
    id: 'roc',
    type: 'roc',
    properties: {
      curveMode: 'observed',
      fprField: 'fpr',
      tprField: 'capture',
      seriesField: 'score',
      pointGeometry: 'stepAfter',
      xScale: 'log',
      fprMin: '.0001',
      fprMax: '.05',
      tooltipFields: '[{"field":"operator","label":"Operator","format":"string"}]'
    }
  };
  const ui = render(<RocProperties component={component} containerId="c" onUpdateComponent={updates} />);
  fireEvent.change(screen.getByLabelText('Point geometry'), { target: { value: 'points' } });
  const saved = JSON.stringify({ ...component, ...updates.mock.calls.at(-1)?.[2] });
  ui.unmount();
  render(<RocProperties component={JSON.parse(saved)} containerId="c" onUpdateComponent={updates} />);
  expect(screen.getByLabelText('Point geometry')).toHaveValue('points');
  expect(screen.getByLabelText('FPR axis')).toHaveValue('log');
  expect(screen.getByLabelText('Maximum FPR')).toHaveValue('.05');
  expect(screen.getByLabelText('Source field')).toHaveValue('operator');
});

it('renders a visible tooltip for mouse and keyboard, independently of the Recharts tooltip store', () => {
  query.data = [
    { score: 'Baseline', fpr: 0.01, tpr: 0.5, cut: 99 },
    { score: 'Model D', fpr: 0.02, tpr: 0.4, cut: 88 }
  ];
  renderRoc();
  const first = screen.getByRole('img', { name: /Baseline:/ });
  const second = screen.getByRole('img', { name: /Model D:/ });
  expect(screen.queryByRole('tooltip')).toBeNull();
  fireEvent.mouseEnter(first);
  expect(screen.getByRole('tooltip')).toBeVisible();
  expect(screen.getByText('Native cut: 99')).toBeVisible();
  fireEvent.mouseLeave(first);
  expect(screen.queryByRole('tooltip')).toBeNull();
  fireEvent.focus(first);
  expect(screen.getByRole('tooltip')).toBeVisible();
  expect(first).toHaveAttribute('aria-describedby', screen.getByRole('tooltip').id);
  fireEvent.mouseEnter(second);
  expect(screen.getByText('Native cut: 88')).toBeVisible();
  fireEvent.mouseLeave(second);
  expect(screen.getByText('Native cut: 99')).toBeVisible();
  fireEvent.keyDown(first, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).toBeNull();
  fireEvent.blur(first);
  fireEvent.focus(second);
  expect(screen.getByText('Native cut: 88')).toBeVisible();
  fireEvent.blur(second);
  expect(screen.queryByRole('tooltip')).toBeNull();
});

it('zooms a log axis to 0.1–3 % with the configured ticks, short tick labels, and keeps the points outside in the table', () => {
  query.data = [
    { score: 'Model B', fpr: 0.0005, tpr: 0.1, cut: 900 },
    { score: 'Model B', fpr: 0.002, tpr: 0.4, cut: 100 },
    { score: 'Model B', fpr: 0.02, tpr: 0.8, cut: 1 },
    { score: 'Model B', fpr: 0.5, tpr: 0.95, cut: 0.01 },
    { score: 'Model B', fpr: 1, tpr: 1, cut: 0 }
  ];
  const { container } = renderRoc({ xScale: 'log', fprMin: '0.001', fprMax: '0.03', fprTicks: '0.001,0.003,0.005,0.01,0.02,0.03,0.5,x' });
  expect(container.querySelectorAll('circle[role="img"]')).toHaveLength(2);
  const ticks = Array.from(container.querySelectorAll('.recharts-xAxis .recharts-cartesian-axis-tick-value')).map(n => n.textContent);
  expect(ticks).toEqual(['0.1%', '0.3%', '0.5%', '1%', '2%', '3%']);
  fireEvent.click(screen.getByRole('button', { name: 'Table' }));
  expect(screen.getAllByRole('row')).toHaveLength(6);
});

it('the axes card stores the FPR ticks', () => {
  const updates = vi.fn();
  render(
    <RocProperties
      component={{ id: 'roc', type: 'roc', properties: { curveMode: 'observed', xScale: 'log' } } as any}
      containerId="c"
      onUpdateComponent={updates}
    />
  );
  const axes = screen.getByRole('button', { name: 'Axes' });
  if (axes.getAttribute('aria-expanded') === 'false') fireEvent.click(axes);
  fireEvent.change(screen.getByLabelText('FPR ticks (optional)'), { target: { value: '0.001,0.01,0.03' } });
  expect(updates.mock.calls.at(-1)?.[2].properties.fprTicks).toBe('0.001,0.01,0.03');
});
