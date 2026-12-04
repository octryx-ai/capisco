import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpToLine, CalendarRange } from 'lucide-react';

/**
 * The editor's quiet offer at the top of a page without "Time range & filters": a page with a filter bar gets a
 * one-click move, any other page the way to the settings card. The viewer never shows it.
 */
export const PageFilterHint: React.FC<{ hasBar: boolean; onMove: () => void; onSetUp: () => void }> = ({ hasBar, onMove, onSetUp }) => {
  const { t } = useTranslation();
  return (
    <div className="apb-pf-hint" role="note">
      <CalendarRange size={14} aria-hidden="true" />
      {hasBar ? (
        <>
          <span>
            {t('pageFilters.hint.bar', {
              defaultValue: 'This page has a filter bar. In the page header it stays at the top, with the time range on the right, and new tiles follow it.'
            })}
          </span>
          <button type="button" onClick={onMove}>
            <ArrowUpToLine size={13} aria-hidden="true" />
            {t('pageFilters.convert.button', { defaultValue: 'Move into the page header' })}
          </button>
        </>
      ) : (
        <>
          <span>{t('pageFilters.hint.none', { defaultValue: 'No time range or filters for the whole page yet.' })}</span>
          <button type="button" onClick={onSetUp}>
            {t('pageFilters.hint.setUp', { defaultValue: 'Set up' })}
          </button>
        </>
      )}
    </div>
  );
};

export default PageFilterHint;
