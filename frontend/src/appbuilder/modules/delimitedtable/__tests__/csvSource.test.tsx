import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useAppBuilderStore } from '../../../store';
import { DelimitedTableComponent } from '../DelimitedTableComponent';

// Default texts with interpolation, as the app's i18n would render them.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: any) =>
      String(options?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_: string, name: string) => String(options?.[name] ?? ''))
  })
}));

/** format "csv" + queryName: a CSV artifact from a page query, header line names the columns. */
const component = (props: Record<string, unknown>) => ({ id: 'csv', type: 'delimitedtable', content: '', properties: props }) as any;

beforeEach(() =>
  act(() => {
    useAppBuilderStore.getState().setPageQueries([{ name: 'artifact', kind: 'provider', providerId: 'reports.artifact', datasetId: '', sql: '', params: {} }]);
  })
);
afterEach(() => act(() => useAppBuilderStore.getState().resetPageQueries()));

it('renders CSV with quoted fields and the header as columns', () => {
  act(() =>
    useAppBuilderStore.getState().setQueryState('artifact', {
      data: [{ text: 'region,"shipped, returned",rate\nRegion A,759,"39.6%"\nRegion B,529,27.6%\n' }],
      isLoading: false,
      error: null
    } as any)
  );
  render((<DelimitedTableComponent component={component({ queryName: 'artifact', value: '${text}', format: 'csv' })} editMode={false} />) as any);
  expect(screen.getByText('shipped, returned')).toBeTruthy();
  expect(screen.getByText('Region A')).toBeTruthy();
  expect(screen.getByText('39.6%')).toBeTruthy();
});

it('hides itself when the record has no text (an image artifact)', () => {
  act(() =>
    useAppBuilderStore
      .getState()
      .setQueryState('artifact', { data: [{ text: null, dataUrl: 'data:image/png;base64,AA==' }], isLoading: false, error: null } as any)
  );
  const { container } = render(
    (<DelimitedTableComponent component={component({ queryName: 'artifact', value: '${text}', format: 'csv', hideWhenEmpty: true })} editMode={false} />) as any
  );
  expect(container.innerHTML).toBe('');
});

const wideCsv = (columns: number, rows: number) => {
  const header = Array.from({ length: columns }, (_, i) => `col${i + 1}`).join(',');
  const lines = Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, i) => `r${r + 1}c${i + 1}`).join(','));
  return [header, ...lines].join('\n');
};

it('pages through the columns of a wide CSV, 30 per page by default', () => {
  act(() => useAppBuilderStore.getState().setQueryState('artifact', { data: [{ text: wideCsv(99, 2) }], isLoading: false, error: null } as any));
  render((<DelimitedTableComponent component={component({ queryName: 'artifact', value: '${text}', format: 'csv' })} editMode={false} />) as any);
  expect(screen.getAllByRole('columnheader')).toHaveLength(30);
  expect(screen.getByText('Columns 1–30 of 99')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Columns 31–60 of 99')).toBeTruthy();
  expect(screen.getByText('col31')).toBeTruthy();
  expect(screen.queryByText('col30')).toBeNull();
  expect(screen.getByText('r2c60')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Columns 91–99 of 99')).toBeTruthy();
  expect(screen.getAllByRole('columnheader')).toHaveLength(9);
  expect((screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(true);
});

it('honours columnPageSize and shows no pager when all columns fit', () => {
  act(() => useAppBuilderStore.getState().setQueryState('artifact', { data: [{ text: wideCsv(12, 1) }], isLoading: false, error: null } as any));
  const { unmount } = render(
    (<DelimitedTableComponent component={component({ queryName: 'artifact', value: '${text}', format: 'csv', columnPageSize: '5' })} editMode={false} />) as any
  );
  expect(screen.getByText('Columns 1–5 of 12')).toBeTruthy();
  unmount();
  render((<DelimitedTableComponent component={component({ queryName: 'artifact', value: '${text}', format: 'csv' })} editMode={false} />) as any);
  expect(screen.getAllByRole('columnheader')).toHaveLength(12);
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
});

it('still limits rows to 100 and says so', () => {
  act(() => useAppBuilderStore.getState().setQueryState('artifact', { data: [{ text: wideCsv(3, 120) }], isLoading: false, error: null } as any));
  render((<DelimitedTableComponent component={component({ queryName: 'artifact', value: '${text}', format: 'csv' })} editMode={false} />) as any);
  expect(screen.getAllByRole('row')).toHaveLength(101);
  expect(screen.getByText('Showing 100 of 120 rows.')).toBeTruthy();
});

it('binds CSV header presentation rules without converting text identities', () => {
  act(() =>
    useAppBuilderStore
      .getState()
      .setQueryState('artifact', { data: [{ text: 'customer_id,score,unused\n001234,1234.50,keep\n000000,0,keep' }], isLoading: false, error: null } as any)
  );
  render(
    <DelimitedTableComponent
      component={component({
        queryName: 'artifact',
        value: '${text}',
        format: 'csv',
        columns: JSON.stringify([
          { name: 'customer_id', label: 'Customer' },
          { name: 'score', label: 'Score', format: 'number', decimals: 2, numberLocale: 'en-GB' },
          { name: 'unused', hidden: true }
        ])
      })}
      editMode={false}
    />
  );
  expect(screen.getByRole('columnheader', { name: 'Customer' })).toBeTruthy();
  expect(screen.getByText('001234')).toBeTruthy();
  expect(screen.getByText('000000')).toBeTruthy();
  expect(screen.getByText('1,234.50')).toBeTruthy();
  expect(screen.getByText('0.00')).toBeTruthy();
  expect(screen.queryByRole('columnheader', { name: 'unused' })).toBeNull();
});

it('renders mixed currency minor units using the hidden raw currency column', () => {
  act(() =>
    useAppBuilderStore.getState().setQueryState('artifact', {
      data: [{ text: 'amount,currency\n145638.000,EUR\n145638.000,JPY\n-12.5,KWD\n0,EUR\n9007199254740993,EUR' }],
      isLoading: false,
      error: null
    } as any)
  );
  render(
    <DelimitedTableComponent
      component={component({
        queryName: 'artifact',
        value: '${text}',
        format: 'csv',
        columns: JSON.stringify([
          { name: 'amount', format: 'number', numberPrecision: 'currency', currencyField: 'currency', numberLocale: 'en-GB' },
          { name: 'currency', hidden: true }
        ])
      })}
      editMode={false}
    />
  );
  for (const text of ['145,638.00', '145,638', '-12.500', '0.00', '9007199254740993']) expect(screen.getByText(text)).toBeTruthy();
  expect(screen.queryByRole('columnheader', { name: 'currency' })).toBeNull();
});

it('starts at the first columns when a same-width artifact replaces the current source', () => {
  act(() =>
    useAppBuilderStore.getState().setQueryState('artifact', { data: [{ artifactId: 'first', text: wideCsv(40, 1) }], isLoading: false, error: null } as any)
  );
  render(<DelimitedTableComponent component={component({ queryName: 'artifact', value: '${text}', format: 'csv' })} editMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Columns 31–40 of 40')).toBeTruthy();
  act(() =>
    useAppBuilderStore.getState().setQueryState('artifact', { data: [{ artifactId: 'second', text: wideCsv(40, 1) }], isLoading: false, error: null } as any)
  );
  expect(screen.getByText('Columns 1–30 of 40')).toBeTruthy();
});

it('can use one horizontal table without a second column pager', () => {
  act(() => useAppBuilderStore.getState().setQueryState('artifact', { data: [{ text: wideCsv(40, 1) }], isLoading: false, error: null } as any));
  render(
    <DelimitedTableComponent component={component({ queryName: 'artifact', value: '${text}', format: 'csv', columnNavigation: 'scroll' })} editMode={false} />
  );
  expect(screen.getAllByRole('columnheader')).toHaveLength(40);
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
});

it('never renders old artifact rows while their replacement is loading or failed', () => {
  act(() => useAppBuilderStore.getState().setQueryState('artifact', { data: [{ text: 'name\nold artifact' }], isLoading: false, error: null } as any));
  render(<DelimitedTableComponent component={component({ queryName: 'artifact', value: '${text}', format: 'csv', hideWhenEmpty: true })} editMode={false} />);
  expect(screen.getByText('old artifact')).toBeTruthy();
  act(() => useAppBuilderStore.getState().setQueryState('artifact', { data: [{ text: 'name\nold artifact' }], isLoading: true, error: null } as any));
  expect(screen.queryByText('old artifact')).toBeNull();
  expect(screen.getByRole('status')).toBeTruthy();
  act(() => useAppBuilderStore.getState().setQueryState('artifact', { data: [], isLoading: false, error: 'unavailable' } as any));
  expect(screen.getByRole('alert')).toHaveTextContent('The table could not be loaded.');
});
