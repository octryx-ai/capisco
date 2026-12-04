/**
 * Notice that the tile has only loaded a section of the data. Why it exists: the table filters and sorts in
 * the browser, i.e. over exactly the loaded rows.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ChevronDown, Server } from 'lucide-react';

export interface RowLimitNoticeProps {
  /** Number of rows loaded. */
  loaded: number;
  /** Rows still visible after filtering in the browser. */
  visible: number;
  /** Is the user filtering right now? Then the filter runs over a subset. */
  isFiltered: boolean;
  /** Next load limit, or null if no further step is possible. */
  nextLimit: number | null;
  /** A reload is in progress. */
  loading?: boolean;
  onLoadMore: () => void;
  /** Can this tile hand the work to the server? Then that is offered instead of another load step. */
  onShowAll?: () => void;
}

/**
 * Fixed warning colours, because the notice IS a warning and has to stay
 * recognisable as one in both themes. Whoever sets the background sets the text
 * colour - here explicitly in both cases (house rule).
 */
// Warning tone from the theme tokens: readable in light and dark without a mode switch.
const TONE = {
  background: 'color-mix(in srgb, var(--cs-warn) 10%, var(--apb-surface))',
  text: 'color-mix(in srgb, var(--cs-warn) 70%, var(--apb-heading))',
  border: 'color-mix(in srgb, var(--cs-warn) 38%, var(--apb-surface))'
};

export const RowLimitNotice: React.FC<RowLimitNoticeProps> = ({ loaded, visible, isFiltered, nextLimit, loading = false, onLoadMore, onShowAll }) => {
  const { t } = useTranslation();
  const toneStyle = TONE;

  // Three situations, three sentences. The empty filtered case is the most
  // dangerous and therefore gets the clearest wording.
  const text =
    isFiltered && visible === 0
      ? t('table.truncatedFilterEmpty', {
          defaultValue: 'No match among the {{loaded}} loaded rows. More rows exist that were not loaded — the filter did not see them.',
          loaded: loaded
        })
      : isFiltered
        ? t('table.truncatedFiltered', {
            defaultValue: 'Filtered within the first {{loaded}} loaded rows only. More rows exist that were not loaded.',
            loaded: loaded
          })
        : t('table.truncated', {
            defaultValue: 'Only the first {{loaded}} rows were loaded — more exist. Sorting and filters apply to the loaded rows only.',
            loaded: loaded
          });

  return (
    <div
      role={isFiltered ? 'alert' : 'status'}
      data-testid="row-limit-notice"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '6px 12px',
        fontSize: '12px',
        backgroundColor: toneStyle.background,
        color: toneStyle.text,
        borderLeft: `1px solid var(--apb-border)`,
        borderRight: `1px solid var(--apb-border)`,
        borderBottom: `1px solid ${toneStyle.border}`
      }}
    >
      <AlertTriangle size={14} style={{ flexShrink: 0 }} aria-hidden="true" />
      <span style={{ flex: 1, minWidth: 0 }}>{text}</span>
      {(onShowAll || nextLimit !== null) && (
        <button
          type="button"
          onClick={onShowAll ?? onLoadMore}
          disabled={loading}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            flexShrink: 0,
            padding: '3px 8px',
            fontSize: '12px',
            borderRadius: 'var(--apb-radius-sm)',
            border: `1px solid ${toneStyle.border}`,
            backgroundColor: toneStyle.background,
            color: toneStyle.text,
            cursor: loading ? 'progress' : 'pointer'
          }}
        >
          {onShowAll ? <Server size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
          {onShowAll
            ? t('table.showAllOnServer', { defaultValue: 'Show all rows' })
            : t('table.loadMoreUpTo', { defaultValue: 'Load more (up to {{num}})', num: nextLimit })}
        </button>
      )}
    </div>
  );
};

export default RowLimitNotice;
