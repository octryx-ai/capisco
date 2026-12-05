/**
 * The display must never state a number that looks like the total result but means the load limit. The
 * platform is checked against made-up numbers: header, pager and the notice above the grid.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { TableHeader } from '../components/TableHeader';
import { RowLimitNotice } from '../components/RowLimitNotice';
import { ServerPagination } from '../components/ServerPagination';
import { getAgGridLocaleText } from '../shared/agGridLocale';
import { initI18next } from '../../../../__tests__/support/translateMock';
import { FRENCH_TEXTS } from './frenchTexts';

// French comes from the translation rows; these are the ones the checks below rely on.
beforeAll(async () => { await initI18next('fr', FRENCH_TEXTS); });

// i18n stays out: what is checked are the component's default texts, not the
// translation catalogue. t(key, {defaultValue, ...}) is reproduced.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options?: Record<string, any>) => {
      // Simulate a pre-existing DB translation that seeding does not overwrite.
      if (_key === 'table.serverCountSkipped') return 'OLD: counting exceeded the time budget';
      const template = String(options?.defaultValue ?? '');
      return template.replace(/\{\{(\w+)\}\}/g, (_matches, name) => String(options?.[name] ?? ''));
    }
  })
}));

describe('the header does not report the load limit as the result', () => {
  const requestOptions = (truncated: boolean, serverMode = false, showSummary: boolean | null = true) =>
    render(
      <TableHeader
        title="Any tile"
        rowCount={200}
        truncated={truncated}
        serverMode={serverMode}
        columnCount={4}
        loading={false}
        onRefresh={() => {}}
        component={{ id: 'grid', type: 'aggrid', properties: showSummary === null ? {} : { showSummary } }}
      />
    );

  test('the count is off by default and stays reachable as the title tooltip', () => {
    requestOptions(false, false, null);
    expect(screen.queryByText(/200 rows/)).not.toBeInTheDocument();
    expect(screen.getByText('Any tile')).toHaveAttribute('title', 'Any tile · 200 rows · 4 columns');
  });

  test('a lower bound stays visible without the summary because it is a warning', () => {
    requestOptions(true, false, false);
    expect(screen.getByText(/at least 200 rows/)).toHaveAttribute('title',
      'Not all matching rows were loaded. Sorting and filters apply to the loaded rows only.');
  });

  test('a complete result is printed as a plain number', () => {
    requestOptions(false);
    expect(screen.getByText(/200 rows/)).toBeInTheDocument();
    expect(screen.queryByText(/at least/)).not.toBeInTheDocument();
  });

  test('client subset retains its filtering warning', () => {
    requestOptions(true);
    expect(screen.getByText(/at least 200 rows/)).toHaveAttribute('title',
      'Not all matching rows were loaded. Sorting and filters apply to the loaded rows only.');
  });

  test('server lower bound explains whole-set filtering and paging', () => {
    requestOptions(true, true);
    expect(screen.getByText(/at least 200 rows/)).toHaveAttribute('title',
      'The displayed count is a lower bound. Filtering, sorting and paging apply to the whole matching set on the server.');
    expect(screen.queryByTitle(/loaded rows only/)).not.toBeInTheDocument();
  });

  test('exact server count needs no lower-bound tooltip', () => {
    requestOptions(false, true);
    expect(screen.getByText(/200 rows/)).not.toHaveAttribute('title');
  });

  test('a truncated result is printed as a lower bound', () => {
    requestOptions(true);
    // This is the core: "200 rows" claims a result, "at least 200 rows" claims
    // only what is actually established.
    expect(screen.getByText(/at least 200 rows/)).toBeInTheDocument();
    expect(screen.queryByText(/^200 rows/)).not.toBeInTheDocument();
  });
});

describe('pagination bar', () => {
  test('complete: unchanged', () => {
    expect(getAgGridLocaleText('en', false)).toBeUndefined();
    expect(getAgGridLocaleText('fr', false)?.of).toBe('de');
  });

  test('truncated: "1 to 25 of 200" becomes "of at least"', () => {
    expect(getAgGridLocaleText('en', true)?.of).toBe('of at least');
    expect(getAgGridLocaleText('fr', true)?.of).toBe('sur au moins');
  });

  test('the remaining translated labels are kept', () => {
    expect(getAgGridLocaleText('fr', true)?.page).toBe('Page');
  });
});

describe('the notice above the grid', () => {
  const renderNotice = (properties: Partial<React.ComponentProps<typeof RowLimitNotice>> = {}) =>
    render(
      <RowLimitNotice
        loaded={200}
        visible={200}
        isFiltered={false}
        nextLimit={1000}
        onLoadMore={() => {}}
        {...properties}
      />
    );

  test('unfiltered: says that only a section was loaded', () => {
    renderNotice();
    expect(screen.getByTestId('row-limit-notice')).toHaveTextContent(
      /Only the first 200 rows were loaded/
    );
  });

  test('filtered: says that the filter ran over a subset', () => {
    renderNotice({ isFiltered: true, visible: 3 });
    expect(screen.getByTestId('row-limit-notice')).toHaveTextContent(
      /Filtered within the first 200 loaded rows only/
    );
  });

  test('filtered and empty: says outright that the filter did not see everything', () => {
    // The most expensive case. Without this sentence the empty grid looks
    // like "there is nothing", but means "there is nothing among the rows
    // that were loaded".
    renderNotice({ isFiltered: true, visible: 0 });
    const tileRect = screen.getByTestId('row-limit-notice');
    expect(tileRect).toHaveTextContent(/More rows exist that were not loaded/);
    expect(tileRect).toHaveAttribute('role', 'alert');
  });

  test('"load more" names the target limit and reports back', () => {
    const reported = vi.fn();
    renderNotice({ nextLimit: 1000, onLoadMore: reported });
    const button = screen.getByRole('button', { name: /Load more \(up to 1000\)/ });
    fireEvent.click(button);
    expect(reported).toHaveBeenCalledTimes(1);
  });

  test('without a next step the notice stays and the button goes', () => {
    renderNotice({ nextLimit: null });
    expect(screen.getByTestId('row-limit-notice')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  /**
   * Where the server can take over, "load more" is the worse of two offers:
   * it moves the boundary, the result stays a slice. So it is replaced rather
   * than placed beside it - two buttons would ask the user to work out which
   * one is the honest one.
   */
  test('where the server can take over, that is offered instead', () => {
    const reported = vi.fn();
    renderNotice({ onShowAll: reported });
    expect(screen.queryByRole('button', { name: /Load more/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Show all rows/ }));
    expect(reported).toHaveBeenCalledTimes(1);
  });

  test('the offer stands even when no further load step is possible', () => {
    renderNotice({ nextLimit: null, onShowAll: () => {} });
    expect(screen.getByRole('button', { name: /Show all rows/ })).toBeInTheDocument();
  });
});

/**
 * The pager of the tile working server-side, in the case where counting the
 * whole set was too expensive to wait for.
 *
 * This is where the same mistake could arise a second time in a new place:
 * with no total to hand, the obvious thing is to print the rows on screen -
 * and "25" under a set of a hundred thousand is exactly the figure that looks
 * like a result and is not one.
 */
describe('the pager without a measured total', () => {
  const bar = (properties: Partial<React.ComponentProps<typeof ServerPagination>> = {}) =>
    render(
      <ServerPagination
        page={0}
        pageSize={25}
        total={null}
        rowsOnPage={25}
        onPage={() => {}}
        {...properties}
      />
    );

  test('states the range and no total', () => {
    bar();
    const paginationBar = screen.getByTestId('server-pagination');
    expect(paginationBar).toHaveTextContent(/1 to 25 \(filtered and sorted on the server\)/);
    expect(paginationBar).not.toHaveTextContent(/of 25/);
  });

  test('with a total it names it', () => {
    bar({ total: 2954 });
    expect(screen.getByTestId('server-pagination')).toHaveTextContent(/1 to 25 of 2954/);
  });

  /**
   * A full page is not necessarily the last one. Without the extra row the
   * old rule guessed "full page = there is more", which is wrong exactly when
   * the set divides evenly by the page size.
   */
  test('the extra row decides whether "next" is offered', () => {
    bar({ hasNextPage: true });
    expect(screen.getByRole('button', { name: /Next page/ })).toBeEnabled();
  });

  test('a full last page does not offer a next one', () => {
    bar({ hasNextPage: false });
    expect(screen.getByRole('button', { name: /Next page/ })).toBeDisabled();
  });

  test('skipped total uses a fresh neutral translation key for either skip reason', () => {
    // Both reasons share countSkipped; do not invent a specific reason here.
    bar({ countSkipped: true, hasNextPage: true });
    const hint = screen.getByTitle(/The exact total is not displayed/);
    expect(hint).toHaveAttribute('title',
      'The exact total is not displayed. Filtering, sorting and paging apply to the whole matching set on the server.');
    expect(screen.queryByTitle(/time budget|takes longer|switched off/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next page/ })).toBeEnabled();
  });

  test('pending total does not claim that counting was skipped', () => {
    bar({ countPending: true, countSkipped: true });
    expect(screen.getByText(/1 to 25 of …/)).not.toHaveAttribute('title');
  });

  test('known exact total does not show a stale skipped-count hint', () => {
    bar({ total: 100, countSkipped: true });
    expect(screen.getByText(/1 to 25 of 100/)).not.toHaveAttribute('title');
  });

  test('a capped total reads "more than" and offers no last page', () => {
    bar({ total: 10000, totalCapped: true, hasNextPage: true });
    const paginationBar = screen.getByTestId('server-pagination');
    expect(paginationBar).toHaveTextContent(/1 to 25 of more than 10,000/);
    expect(screen.getByText(/1 to 25 of more than/)).toHaveAttribute('title',
      'The total exceeds the counting limit. Filtering, sorting and paging apply to the whole matching set on the server.');
    expect(paginationBar).not.toHaveTextContent(/Page 1 of/);
    expect(screen.getByRole('button', { name: /Last page/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Next page/ })).toBeEnabled();
  });

  test('while counting, the page is there and the total says so', () => {
    bar({ countPending: true, hasNextPage: true });
    expect(screen.getByTestId('server-pagination')).toHaveTextContent(/1 to 25 of …/);
  });
});
