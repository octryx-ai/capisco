import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw, AlertTriangle, Download, Columns } from 'lucide-react';
import { ContainerComponent } from '../../../types';
import { readableTextColor } from '../../contentviewtable/contentViewTablePresentation';
import { TitleIcon } from '../../../components/common/TitleIcon';
import { showSummary } from '../../widgetSummary';

interface TableHeaderProps {
  title: string;
  rowCount: number;
  /**
   * Are there more rows than were loaded? Then `rowCount` is NOT the result
   * but the load limit - and the label has to say so.
   */
  truncated?: boolean;
  /** Active server paging applies filters and sorting to the whole matching set. */
  serverMode?: boolean;
  columnCount: number;
  loading: boolean;
  error?: string | null;
  onRefresh: () => void;
  onExportCsv?: () => void;
  onColumnSettings?: () => void;
  onCopyComponent?: (component: ContainerComponent, containerId: string) => void;
  onDeleteComponent?: (componentId: string, containerId: string) => void;
  onOpenSettings?: (component: ContainerComponent, containerId: string) => void;
  /** Optional inline server pagination controls merged into the header toolbar. */
  pagination?: React.ReactNode;
  component?: ContainerComponent;
  containerId?: string;
}

export const TableHeader: React.FC<TableHeaderProps> = ({
  title,
  rowCount,
  truncated = false,
  serverMode = false,
  columnCount,
  loading,
  error,
  onRefresh,
  onExportCsv,
  onColumnSettings,
  onCopyComponent,
  onDeleteComponent,
  onOpenSettings,
  pagination,
  component,
  containerId
}) => {
  const { t } = useTranslation();
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerWidth, setHeaderWidth] = useState(0);

  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const measure = () => setHeaderWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, error]);

  // Loading state
  if (loading) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          color: 'var(--apb-muted)',
          minHeight: '60px',
          border: '1px solid var(--apb-border)',
          borderRadius: 'var(--apb-radius-sm)',
          backgroundColor: 'var(--apb-surface-sunken)'
        }}
      >
        <RefreshCw size={20} style={{ marginRight: '8px' }} />
        {t('table.loadingData', { defaultValue: 'Loading data...' })}
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          color: 'color-mix(in srgb, var(--cs-danger) 75%, var(--apb-heading))',
          minHeight: '60px',
          border: '1px solid color-mix(in srgb, var(--cs-danger) 38%, var(--apb-surface))',
          borderRadius: 'var(--apb-radius-sm)',
          backgroundColor: 'color-mix(in srgb, var(--cs-danger) 10%, var(--apb-surface))'
        }}
      >
        <AlertTriangle size={20} style={{ marginRight: '8px' }} />
        {error}
      </div>
    );
  }

  const isCompactHeader = component?.properties?.compactHeader === true || component?.properties?.compactHeader === 'true' || columnCount === 1;
  const isNarrowHeader = !isCompactHeader && headerWidth > 0 && headerWidth < (pagination ? 680 : 540);
  // The row/column count is an automatic summary: shown on request, or always when it is a lower bound (a warning).
  const showCount = !pagination && (showSummary(component?.properties) || truncated);
  const fullCount = [
    truncated
      ? t('table.rowCountAtLeast', { defaultValue: 'at least {{num}} rows', num: rowCount })
      : t('table.rowCount', { defaultValue: '{{num}} rows', num: rowCount }),
    !isCompactHeader && columnCount > 0 ? t('table.columnCount', { defaultValue: '{{num}} columns', num: columnCount }) : ''
  ]
    .filter(Boolean)
    .join(' · ');
  const truncatedHint = !truncated
    ? undefined
    : serverMode
      ? t('table.serverRowCountLowerBoundHint', {
          defaultValue: 'The displayed count is a lower bound. Filtering, sorting and paging apply to the whole matching set on the server.'
        })
      : t('table.rowCountTruncatedHint', {
          defaultValue: 'Not all matching rows were loaded. Sorting and filters apply to the loaded rows only.'
        });
  const divider = <span aria-hidden="true" style={{ width: '1px', height: '16px', backgroundColor: 'var(--apb-border)', margin: '0 6px', flexShrink: 0 }} />;

  return (
    <div
      ref={headerRef}
      style={{
        minHeight: '38px',
        padding: '5px 12px',
        backgroundColor: 'var(--apb-surface)',
        color: 'var(--apb-heading)',
        border: '1px solid var(--apb-border)',
        borderTopLeftRadius: 'var(--apb-radius)',
        borderTopRightRadius: 'var(--apb-radius)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '6px 10px'
      }}
    >
      {/* Title with an optional icon - the same setting as on the detail
          tile, so that tiles on the same page look alike. */}
      <div
        style={{
          fontWeight: 600,
          fontSize: '14px',
          letterSpacing: '-0.01em',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          minWidth: 0,
          flex: '1 1 auto'
        }}
      >
        <TitleIcon name={component?.properties?.titleIcon} color={component?.properties?.titleIconColor || 'var(--apb-heading)'} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={showCount || pagination ? title : `${title} · ${fullCount}`}>
          {title}
        </span>
        {showCount && (
          <span
            style={{ fontSize: '12px', fontWeight: 400, color: 'var(--apb-muted, var(--apb-text))', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
            title={truncatedHint}
          >
            {isCompactHeader || isNarrowHeader ? (truncated ? `${rowCount}+` : String(rowCount)) : fullCount}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
        {pagination}
        {pagination && divider}
        {!isCompactHeader && onColumnSettings && (
          <button
            type="button"
            onClick={onColumnSettings}
            title={t('filterTabs.columnSettings', { defaultValue: 'Column settings' })}
            aria-label={t('filterTabs.columnSettings', { defaultValue: 'Column settings' })}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              height: '26px',
              padding: isNarrowHeader ? '0 6px' : '0 8px',
              background: 'var(--apb-surface)',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              color: 'var(--apb-text)',
              fontSize: '12px',
              fontWeight: 500,
              cursor: 'pointer'
            }}
          >
            <Columns size={13} aria-hidden="true" />
            {!isNarrowHeader && t('editor.columnsLayout', { defaultValue: 'Columns' })}
          </button>
        )}

        {/* CSV Export Button */}
        {!isCompactHeader && onExportCsv && rowCount > 0 && (
          <button
            onClick={onExportCsv}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '26px',
              height: '26px',
              backgroundColor: 'transparent',
              border: '1px solid transparent',
              color: readableTextColor('transparent'),
              cursor: 'pointer',
              padding: '0',
              borderRadius: 'var(--apb-radius-sm)'
            }}
            title={t('table.exportCsv', { defaultValue: 'Export as CSV' })}
          >
            <Download size={14} />
          </button>
        )}

        <button
          onClick={onRefresh}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '26px',
            height: '26px',
            backgroundColor: 'transparent',
            border: '1px solid transparent',
            color: readableTextColor('transparent'),
            cursor: 'pointer',
            padding: '0',
            borderRadius: 'var(--apb-radius-sm)'
          }}
          title={t('table.refreshData', { defaultValue: 'Refresh data' })}
        >
          <RefreshCw size={14} />
        </button>
      </div>
    </div>
  );
};
