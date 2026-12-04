import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useAppBuilderStore } from '../../../store';
import { PageQueriesSection } from '../../panels/PageQueriesSection';
import { OPEN_WIDGET_EDITOR } from '../WidgetEditorHost';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: any) => String(o?.defaultValue || key).replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => String(o?.[k] ?? ''))
  })
}));
const auth = vi.hoisted(() => ({ admin: false }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ hasRole: (r: string) => auth.admin && r === 'ADMIN' }) }));

const SQL = "SELECT period_text FROM periods WHERE tenant = '${filter.tenant}'";

beforeEach(() => {
  act(() => {
    useAppBuilderStore.getState().setPageQueries([
      { name: 'anaPeriod', datasetId: 45, sql: SQL, description: 'Reporting period and comparisons' },
      {
        name: 'chartCategory',
        kind: 'chart',
        datasetId: '45',
        sql: '',
        chart: { version: 1, metrics: [{ id: 'volume', metric: 'volume', label: 'Volume EUR' }], x: { column: 'category' } }
      }
    ]);
    useAppBuilderStore.setState({
      containers: [
        {
          id: 'c1',
          components: [
            { id: 'tree', type: 'treemap', content: 'Volume by category', properties: { queryName: 'chartCategory' } },
            { id: 'head', type: 'text', content: 'Period {{queries.anaPeriod.data.0.period_text}}', properties: {} },
            { id: 'kpi', type: 'stat', content: '', properties: { queryName: 'anaPeriod', valueField: 'period_text' } }
          ]
        }
      ]
    } as any);
  });
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
  auth.admin = false;
});

test('the overview says in words what a query delivers and who uses it; a tile opens its editor', () => {
  render(<PageQueriesSection datasets={[]} />);
  expect(screen.getByText('Reporting period and comparisons')).toBeTruthy();
  expect(screen.getByText('Volume EUR by category')).toBeTruthy();
  // the technical name stays, small
  expect(screen.getByText('anaPeriod')).toBeTruthy();
  expect(screen.getByText('1 bindings')).toBeTruthy();
  const opened = vi.fn();
  document.addEventListener(OPEN_WIDGET_EDITOR, e => opened((e as CustomEvent).detail));
  fireEvent.click(screen.getByRole('button', { name: 'Volume by category' }));
  expect(opened).toHaveBeenCalledWith({ componentId: 'tree' });
});

test('non-administrators see no SQL in the overview, administrators see and edit it', () => {
  const { unmount } = render(<PageQueriesSection datasets={[]} />);
  fireEvent.click(screen.getByText('anaPeriod'));
  expect(document.body.textContent).not.toContain('SELECT');
  expect(screen.queryByRole('textbox', { name: 'SQL' })).toBeNull();
  expect(screen.queryByLabelText('Source')).toBeNull();
  expect(screen.getByText('Hand-written SQL is shown to administrators only.')).toBeTruthy();
  unmount();

  auth.admin = true;
  render(<PageQueriesSection datasets={[]} />);
  fireEvent.click(screen.getByText('anaPeriod'));
  expect((screen.getByRole('textbox', { name: 'SQL' }) as HTMLTextAreaElement).value).toBe(SQL);
});
