/**
 * The list tile with a mapping list as its row source. What prompted this: mapping lists could only be used
 * per single value.
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { ListComponent } from '../ListComponent';
import { settleResponses } from '../../../../testing/settleResponses';
import { forgetMappingLists } from '../../../services/mappingListCache';

// The tile binds i18next directly (not via the hook). The replacement returns
// the English default text - which is exactly what the user sees without a
// translation, and what is asserted on below.
const translate = vi.hoisted(() => (entryKey: string, o?: any) => o?.defaultValue ?? entryKey);
vi.mock('i18next', () => ({ default: { t: translate, language: 'en' } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: translate }) }));

// The service is the boundary to the server. What lies behind it does not
// belong in this test - what counts here is what the tile makes of the entries.
const fetchList = vi.hoisted(() => vi.fn());
vi.mock('../../../services/MappingListService', () => ({
  default: { getMappingListById: fetchList },
  setAuthContext: () => {}
}));

// Without a mapping list the tile falls back to named page queries; without a
// page context there are none.
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: () => ({ exists: false, data: [], loading: false, error: null }),
  usePageQueryNames: () => []
}));

/** Invented list: three levels of a check result. */
const CHECK_LEVELS = [
  {
    sourceValue: 'G', displayValue: 'Passed', textValue: 'Passed',
    iconName: 'fas fa-check', iconColor: '#0a7d2b', sortOrder: 0, isActive: true
  },
  {
    sourceValue: 'A', displayValue: 'Needs a look', textValue: 'Needs a look',
    iconName: 'fas fa-question-circle', iconColor: '#b58900', sortOrder: 1, isActive: true
  },
  {
    sourceValue: 'R', displayValue: 'Failed', textValue: 'Failed',
    iconName: 'fas fa-times', iconColor: '#a11212', sortOrder: 2, isActive: true
  }
];

const tile = (properties: Record<string, any>) => ({
  id: 'check-levels-tile',
  type: 'list',
  content: '',
  properties
} as any);

const WITH_LIST = {
  mappingListId: '1001',
  titleTemplate: '${displayValue}',
  valueTemplate: '${sourceValue}'
};

beforeEach(() => {
  forgetMappingLists();
  fetchList.mockReset();
});

describe('list widget from a mapping list', () => {
  it('shows every entry of the list with its display text and source value', async () => {
    fetchList.mockResolvedValue({ id: 1001, name: 'Check levels', items: CHECK_LEVELS });

    render(<ListComponent component={tile(WITH_LIST)} editMode={false} />);

    await waitFor(() => expect(screen.getByText('Passed')).toBeTruthy());
    expect(screen.getByText('Needs a look')).toBeTruthy();
    expect(screen.getByText('Failed')).toBeTruthy();
    // The source values are on the right - they are what is in the data
    expect(screen.getByText('G')).toBeTruthy();
    expect(screen.getByText('R')).toBeTruthy();
    expect(fetchList).toHaveBeenCalledWith(1001);
  });

  it('keeps the order of the list, not that of the source value', async () => {
    // Deliberately delivered out of order: sortOrder decides, not the order of
    // the response and not the code. The business user arranges the entries in
    // the list's editor, and exactly that order has to hold.
    fetchList.mockResolvedValue({
      id: 1001, name: 'Check levels',
      items: [CHECK_LEVELS[2], CHECK_LEVELS[0], CHECK_LEVELS[1]]
    });

    const { container } = render(<ListComponent component={tile(WITH_LIST)} editMode={false} />);

    await waitFor(() => expect(screen.getByText('Passed')).toBeTruthy());
    const texts = [...container.querySelectorAll('div')]
      .map(d => d.textContent)
      .filter((s): s is string => !!s);
    const expectedOrder = ['Passed', 'Needs a look', 'Failed']
      .map(name => texts.findIndex(s => s === name));
    expect(expectedOrder[0]).toBeLessThan(expectedOrder[1]);
    expect(expectedOrder[1]).toBeLessThan(expectedOrder[2]);
  });

  it('leaves inactive entries out', async () => {
    fetchList.mockResolvedValue({
      id: 1001, name: 'Check levels',
      items: [...CHECK_LEVELS, {
        sourceValue: 'X', displayValue: 'Withdrawn', sortOrder: 3, isActive: false
      }]
    });

    render(<ListComponent component={tile(WITH_LIST)} editMode={false} />);

    await waitFor(() => expect(screen.getByText('Passed')).toBeTruthy());
    expect(screen.queryByText('Withdrawn')).toBeNull();
  });

  it('shows the icon of an entry in its colour', async () => {
    fetchList.mockResolvedValue({ id: 1001, name: 'Check levels', items: CHECK_LEVELS });

    const { container } = render(<ListComponent component={tile(WITH_LIST)} editMode={false} />);

    await waitFor(() => expect(screen.getByText('Passed')).toBeTruthy());
    // The list's colours have to show up in the result - without them the tile
    // would be worthless as a legend beside a chart. The comparison is in rgb:
    // the style property normalises hex values, so comparing against "#0a7d2b"
    // would always fail and would say nothing about the colour.
    const alsRgb = (hex: string): string => {
      const n = parseInt(hex.slice(1), 16);
      return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
    };
    const assignedColors = [...container.querySelectorAll('[style]')]
      .map(e => (e as HTMLElement).style.color)
      .filter(Boolean);
    for (const color of ['#0a7d2b', '#b58900', '#a11212']) {
      expect(assignedColors).toContain(alsRgb(color));
    }
  });

  it('invents nothing when no list is selected', async () => {
    // Without a list AND without a query no row may appear in production. The
    // tile carries sample rows for the editor - those must never leak into the
    // published page.
    render(<ListComponent component={tile({ titleTemplate: '${displayValue}' })} editMode={false} />);

    await waitFor(() => expect(screen.getByText('No entries')).toBeTruthy());
    expect(fetchList).not.toHaveBeenCalled();
    expect(screen.queryByText('Passed')).toBeNull();
  });

  it('invents no rows in the editor either when a list is selected but empty', async () => {
    // The sample rows carry record fields and fit no mapping list: with them
    // there would be three empty rows here instead of the information that the
    // list is empty.
    fetchList.mockResolvedValue({ id: 1001, name: 'Check levels', items: [] });

    render(<ListComponent component={tile(WITH_LIST)} editMode={true} />);

    await waitFor(() => expect(screen.getByText('No entries')).toBeTruthy());
  });

  it('does not pass a list that failed to load off as an empty one', async () => {
    // A list that did not arrive must not crash the tile and must not invent
    // anything - but it is not an empty list either. The two look the same to
    // the reader and only one of them is true, which is why the tile stays on
    // "not here yet" and asks again instead of stating "No entries".
    fetchList.mockRejectedValue(new Error('Status 500'));

    render(<ListComponent component={tile(WITH_LIST)} editMode={false} />);

    await waitFor(() => expect(fetchList).toHaveBeenCalled());
    await settleResponses();
    expect(screen.queryByText('No entries')).toBeNull();
    expect(screen.queryByText('Passed')).toBeNull();
  });

  it('takes the list and not the query beside it', async () => {
    // Configuring both is a configuration error. That the list wins is the
    // reasoned choice (see ListComponent) - silently running the query would
    // make the tile inexplicable.
    fetchList.mockResolvedValue({ id: 1001, name: 'Check levels', items: CHECK_LEVELS });
    const fetchCall = vi.fn();
    (global as any).fetch = fetchCall;

    render(<ListComponent component={tile({
      ...WITH_LIST, query: 'SELECT 1', dataLimit: '100'
    })} editMode={false} />);

    await waitFor(() => expect(screen.getByText('Passed')).toBeTruthy());
    expect(fetchCall).not.toHaveBeenCalled();
  });
});
