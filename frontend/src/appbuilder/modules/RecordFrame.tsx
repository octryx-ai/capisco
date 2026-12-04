import React from 'react';
import { useTranslation } from 'react-i18next';
import { resolveI18n } from '../utils/textResolve';
import { RecordIcon } from './RecordIcon';
export function RecordFrame({
  title,
  loading,
  error,
  empty,
  emptyText,
  sample,
  compact,
  headerActions,
  titleIcon,
  children
}: {
  title?: string;
  loading: boolean;
  error?: string | null;
  empty: boolean;
  emptyText: string;
  sample?: boolean;
  compact?: boolean;
  headerActions?: React.ReactNode;
  titleIcon?: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <section className={`apb-record-panel${compact ? ' apb-record-compact' : ''}`}>
      {(title || headerActions) && (
        <div className="apb-record-head">
          {title && (
            <h2 className="apb-record-title">
              <RecordIcon name={titleIcon} size={22} />
              {resolveI18n(title, t)}
            </h2>
          )}
          {headerActions}
        </div>
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : loading ? (
        <p role="status">{t('widget.loadingData', { defaultValue: 'Loading data...' })}</p>
      ) : empty ? (
        <p role="status" className="apb-record-empty">
          {emptyText}
        </p>
      ) : (
        children
      )}
      {sample && <small>{t('widget.sampleData', { defaultValue: 'Sample data (editor mode)' })}</small>}
    </section>
  );
}
