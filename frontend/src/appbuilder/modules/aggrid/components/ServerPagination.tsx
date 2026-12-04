/**
 * Pagination bar for the tile that works server-side. Why one of our own rather than AG Grid's: in this
 * mode the grid holds only ONE page.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronsLeft, ChevronLeft, ChevronRight, ChevronsRight } from 'lucide-react';

export interface ServerPaginationProps {
  /** Zero-based page number. */
  page: number;
  pageSize: number;
  /** Rows in the whole set, or null if the server did not state it. */
  total: number | null;
  /** Rows on the page currently shown. */
  rowsOnPage: number;
  /**
   * Is there a page after this one? The page query asks for one row more than it shows, so this is known
   * even without a total - and it is what the "next" button needs.
   */
  hasNextPage?: boolean;
  /**
   * The total was not measured (counting disabled or its budget exceeded).
   * No exact figure is shown; server filtering, sorting and paging still apply.
   */
  countSkipped?: boolean;
  /** The count stopped at its cap: `total` is the cap, the set is larger. */
  totalCapped?: boolean;
  /** The page is shown, the total is still being counted. */
  countPending?: boolean;
  loading?: boolean;
  /** Compact borderless mode embedded directly inside TableHeader. */
  inline?: boolean;
  onPage: (page: number) => void;
}

export const ServerPagination: React.FC<ServerPaginationProps> = ({
  page,
  pageSize,
  total,
  rowsOnPage,
  hasNextPage,
  countSkipped = false,
  totalCapped = false,
  countPending = false,
  loading = false,
  inline = false,
  onPage
}) => {
  const { t } = useTranslation();

  // A capped total is a lower bound: no page count, no "last page".
  const pages = total !== null && !totalCapped && pageSize > 0
    ? Math.max(1, Math.ceil(total / pageSize))
    : null;
  const first = rowsOnPage === 0 ? 0 : page * pageSize + 1;
  const last = page * pageSize + rowsOnPage;
  const atStart = page <= 0;
  // Without a total, the extra row the page query fetched decides. Only where
  // even that is unavailable does the old rule stand in: a page that is not
  // full is the last one.
  const atEnd = pages !== null
    ? page >= pages - 1
    : (hasNextPage === undefined ? rowsOnPage < pageSize : !hasNextPage);

  const button = (
    itemKey: string,
    label: string,
    symbol: React.ReactNode,
    target: number,
    off: boolean
  ) => (
    <button
      key={itemKey}
      type="button"
      aria-label={label}
      title={label}
      disabled={off || loading}
      onClick={() => onPage(target)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: inline ? '24px' : undefined,
        height: inline ? '24px' : undefined,
        padding: inline ? '0' : '3px 6px',
        borderRadius: 'var(--apb-radius-sm)',
        border: `1px solid var(--apb-border)`,
        backgroundColor: 'var(--apb-surface)',
        color: 'var(--apb-muted)',
        opacity: off || loading ? 0.4 : 1,
        cursor: off || loading ? 'default' : 'pointer'
      }}
    >
      {symbol}
    </button>
  );

  const inlineRange = total !== null && totalCapped
    ? `${first}–${last} / ${total.toLocaleString()}+`
    : countPending
      ? `${first}–${last} / …`
      : total !== null
        ? `${first}–${last} / ${total.toLocaleString()}`
        : `${first}–${last}`;

  return (
    <div
      data-testid="server-pagination"
      style={inline ? {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '12px',
        color: 'var(--apb-muted)',
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap'
      } : {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: '8px',
        padding: '6px 12px',
        fontSize: '12px',
        color: 'var(--apb-muted)',
        borderLeft: `1px solid var(--apb-border)`,
        borderRight: `1px solid var(--apb-border)`,
        borderBottom: `1px solid var(--apb-border)`
      }}
    >
      <span
        style={inline ? { marginRight: '4px', fontVariantNumeric: 'tabular-nums' } : undefined}
        title={total !== null && totalCapped
          ? t('table.serverTotalCappedHint', {
              defaultValue: 'The total exceeds the counting limit. Filtering, sorting and paging apply to the whole matching set on the server.'
            })
          : countSkipped && total === null && !countPending
          ? t('table.serverTotalUnavailableHint', {
              defaultValue: 'The exact total is not displayed. Filtering, sorting and paging apply to the whole matching set on the server.'
            })
          : undefined}
      >
        {inline ? inlineRange : (total !== null && totalCapped
          ? t('table.serverRangeMore', {
              defaultValue: '{{from}} to {{to}} of more than {{total}} (filtered and sorted on the server)',
              from: first,
              to: last,
              total: total.toLocaleString()
            })
          : countPending
          ? t('table.serverRangeCounting', {
              defaultValue: '{{from}} to {{to}} of … (filtered and sorted on the server)',
              from: first,
              to: last
            })
          : total !== null
          ? t('table.serverRange', {
              defaultValue: '{{from}} to {{to}} of {{total}} (filtered and sorted on the server)',
              from: first,
              to: last,
              total: total
            })
          : t('table.serverRangeUnknown', {
              defaultValue: '{{from}} to {{to}} (filtered and sorted on the server)',
              from: first,
              to: last
            }))}
      </span>
      {button('anfang', t('table.firstPage', { defaultValue: 'First page' }),
        <ChevronsLeft size={13} aria-hidden="true" />, 0, atStart)}
      {button('zurueck', t('table.previousPage', { defaultValue: 'Previous page' }),
        <ChevronLeft size={13} aria-hidden="true" />, page - 1, atStart)}
      <span style={inline ? { padding: '0 4px', color: 'var(--apb-text)', fontWeight: 500 } : undefined}>
        {pages !== null
          ? t('table.pageOf', { defaultValue: 'Page {{page}} of {{pages}}', page: page + 1, pages: pages })
          : t('table.page', { defaultValue: 'Page {{page}}', page: page + 1 })}
      </span>
      {button('tilesAbove', t('table.nextPage', { defaultValue: 'Next page' }),
        <ChevronRight size={13} aria-hidden="true" />, page + 1, atEnd)}
      {button('ende', t('table.lastPage', { defaultValue: 'Last page' }),
        <ChevronsRight size={13} aria-hidden="true" />, (pages ?? 1) - 1, atEnd || pages === null)}
    </div>
  );
};

export default ServerPagination;
