/**
 * The chart tile with and without a mapping list. These tests check the PLATFORM, not the contents of this
 * installation: invented mapping list (states of a shipment), invented data rows, invented field names.
 */
import { render, screen } from '@testing-library/react';
import { ChartComponent } from '../ChartComponent';

// jsdom does not know ResizeObserver, which recharts needs. Same stub as in
// modules/__tests__/newWidgets.render.test.tsx.
beforeAll(() => {
  (global as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const translate = vi.hoisted(() => (key: string, o?: any) => o?.defaultValue ?? key);
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: translate }) }));

/** Invented list: three states of a shipment with maintained colours. */
const SHIPMENT_STATES = vi.hoisted(() => [
  { sourceValue: 'A', displayValue: 'Accepted', iconColor: '#0a7d2b' },
  { sourceValue: 'T', displayValue: 'In transit', iconColor: '#1d5fb8' },
  { sourceValue: 'D', displayValue: 'Delivered', backgroundColor: '#155e2f' }
]);

// Only the LOADING is replaced. The value -> item lookup stays the real one.
const listItems = vi.hoisted(() => ({ current: [] as any[] }));
vi.mock('../../../services/mappingListCache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../services/mappingListCache')>()),
  useMappingItems: (id: string) => (id ? listItems.current : [])
}));

/** Invented rows in long format: one row per point AND series. */
const LONG_ROWS = [
  { dimension: 'Shipment state', code: 'A', amount: 12 },
  { dimension: 'Shipment state', code: 'T', amount: 7 },
  { dimension: 'Shipment state', code: 'D', amount: 20 },
  // A value the list does NOT know - a roll-up of the query.
  { dimension: 'Shipment state', code: 'Collected', amount: 3 }
];

// Mutable so one test can reverse the order.
const rows = vi.hoisted(() => ({ current: [] as any[] }));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: () => ({ exists: true, data: rows.current, loading: false, error: null, row: null, run: () => {}, truncated: false }),
  usePageQueryNames: () => []
}));

// The titles of these tiles name no tenant; the registry stays out of it.
vi.mock('../../../utils/tenants', () => ({
  needsTenants: () => false,
  useTenants: () => {}
}));

/** Bar chart in long format - one series per code. */
const tile = (properties: Record<string, any>) => ({
  id: 'test-chart',
  type: 'chart',
  content: 'Shipment states',
  properties: { queryName: 'states', chartType: 'bar', ...properties }
}) as any;

const LONG_FORMAT = { xField: 'dimension', seriesField: 'code', valueField: 'amount' };

/** The colour of the swatch next to a legend label. */
const legendColor = (label: string): string | undefined => {
  const entry = screen.getByText(label).closest('span');
  const swatch = entry?.querySelector('span');
  return (swatch as HTMLElement | null)?.style.background || undefined;
};

beforeEach(() => {
  listItems.current = [];
  rows.current = LONG_ROWS;
});

describe('chart WITH a mapping list', () => {
  beforeEach(() => {
    listItems.current = SHIPMENT_STATES;
  });

  test('a code becomes the display text in the legend', () => {
    render(<ChartComponent component={tile({ ...LONG_FORMAT, mappingListId: '7' })} editMode={false} />);
    expect(screen.getByText('Accepted')).toBeTruthy();
    expect(screen.getByText('In transit')).toBeTruthy();
    expect(screen.getByText('Delivered')).toBeTruthy();
  });

  test('an unknown code stays - its bar does not disappear', () => {
    render(<ChartComponent component={tile({ ...LONG_FORMAT, mappingListId: '7' })} editMode={false} />);
    expect(screen.getByText('Collected')).toBeTruthy();
  });

  test('colour follows the VALUE, not the position', () => {
    render(<ChartComponent component={tile({ ...LONG_FORMAT, mappingListId: '7' })} editMode={false} />);
    // The maintained tones of the list, not palette slots 1..3.
    expect(legendColor('Accepted')).toBe('rgb(10, 125, 43)');
    expect(legendColor('In transit')).toBe('rgb(29, 95, 184)');
    // Background beats icon colour - a bar is an area.
    expect(legendColor('Delivered')).toBe('rgb(21, 94, 47)');
  });

  test('the same colour even when the series arrive in another order', () => {
    // This is what the position model cannot do: here 'D' comes first, yet
    // every code keeps its tone.
    rows.current = [...LONG_ROWS].reverse();
    render(<ChartComponent component={tile({ ...LONG_FORMAT, mappingListId: '7' })} editMode={false} />);
    expect(legendColor('Delivered')).toBe('rgb(21, 94, 47)');
    expect(legendColor('Accepted')).toBe('rgb(10, 125, 43)');
  });

  test('an unknown code still gets a tone - it does not stay colourless', () => {
    render(<ChartComponent component={tile({ ...LONG_FORMAT, mappingListId: '7' })} editMode={false} />);
    const color = legendColor('Collected');
    expect(color).toBeTruthy();
    // And it is its previous palette slot, not the tone of a maintained code.
    expect(color).not.toBe('rgb(10, 125, 43)');
  });

  test('a pie chart resolves the x column', () => {
    render(
      <ChartComponent
        component={tile({ chartType: 'pie', xField: 'code', yFields: 'amount', mappingListId: '7' })}
        editMode={false}
      />
    );
    expect(screen.getByText('Accepted')).toBeTruthy();
    expect(screen.getByText('Delivered')).toBeTruthy();
    expect(screen.getByText('Collected')).toBeTruthy();
  });
});

describe('chart WITHOUT a mapping list - everything as before', () => {
  test('the legend shows the raw values', () => {
    listItems.current = SHIPMENT_STATES;
    // No mappingListId: the list is there but unused. No chart may behave
    // differently unasked.
    render(<ChartComponent component={tile(LONG_FORMAT)} editMode={false} />);
    expect(screen.getByText('A')).toBeTruthy();
    expect(screen.getByText('T')).toBeTruthy();
    expect(screen.getByText('D')).toBeTruthy();
    expect(screen.queryByText('Accepted')).toBeNull();
  });

  test('the colours are the palette slots by position', () => {
    render(<ChartComponent component={tile(LONG_FORMAT)} editMode={false} />);
    // First slot of the audited palette in the light set.
    expect(legendColor('A')).toBe('rgb(42, 120, 214)');
    expect(legendColor('T')).toBe('rgb(27, 175, 122)');
  });

  test("a tile's own colour list still wins", () => {
    render(<ChartComponent component={tile({ ...LONG_FORMAT, colors: '#111111,#222222' })} editMode={false} />);
    expect(legendColor('A')).toBe('rgb(17, 17, 17)');
    expect(legendColor('T')).toBe('rgb(34, 34, 34)');
  });
});
