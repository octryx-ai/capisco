import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePageQuery } from '../../hooks/usePageData';
import { RowBindingContext } from '../../utils/rowContext';
import { resolveI18n } from '../../utils/textResolve';
import type { Container } from '../../types';
import './repeat.css';

/**
 * Container.repeatQuery: the container is rendered once per row of a named page query, and every widget inside reads that row as {{row.<field>}}.
 * Edit mode shows the template once, bound to the first row when there is one, so the author designs one instance with real values.
 */
export const DEFAULT_REPEAT_LIMIT = 50;
export const MAX_REPEAT_LIMIT = 500;

export const repeatLimitOf = (container: Pick<Container, 'repeatLimit'>): number => {
  const n = Math.trunc(Number(container.repeatLimit));
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_REPEAT_LIMIT) : DEFAULT_REPEAT_LIMIT;
};

export const RepeatedContainer: React.FC<{
  container: Container;
  editMode: boolean;
  render: (instanceKey: string) => React.ReactNode;
}> = ({ container, editMode, render }) => {
  const { t } = useTranslation();
  const query = usePageQuery(container.repeatQuery || null);
  const rows = query.data;
  // Optional paging (repeatPageSize): a new result (search, refresh) starts at page one.
  const pageSize = Math.trunc(Number(container.repeatPageSize)) > 0 ? Math.min(100, Math.trunc(Number(container.repeatPageSize))) : 0;
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    setOffset(0);
  }, [rows]);
  if (editMode) {
    return <RowBindingContext.Provider value={rows[0] ?? null}>{render(container.id)}</RowBindingContext.Provider>;
  }
  if (!query.exists) return null;
  if (query.loading && rows.length === 0) {
    return (
      <div className="apb-repeat-state" role="status">
        {t('common.loading', { defaultValue: 'Loading…' })}
      </div>
    );
  }
  if (query.error)
    return (
      <div className="apb-repeat-state apb-repeat-error" role="alert">
        {query.error}
      </div>
    );
  if (rows.length === 0) {
    const empty = resolveI18n(container.repeatEmptyText || '', t);
    return empty ? (
      <div className="apb-repeat-state" role="status">
        {empty}
      </div>
    ) : null;
  }
  const limit = repeatLimitOf(container);
  const keyField = container.repeatKeyField || '';
  const capped = rows.slice(0, limit);
  const start = pageSize ? Math.min(offset, Math.max(0, Math.ceil(capped.length / pageSize) * pageSize - pageSize)) : 0;
  const shown = pageSize ? capped.slice(start, start + pageSize) : capped;
  return (
    <div className={container.repeatLayout === 'inline' ? 'apb-repeat apb-repeat-inline' : 'apb-repeat'} data-repeat={container.id}>
      {shown.map((row, index) => {
        const key = keyField && row?.[keyField] !== undefined && row?.[keyField] !== null ? String(row[keyField]) : String(index);
        return (
          <RowBindingContext.Provider key={key} value={row}>
            {render(`${container.id}::${key}`)}
          </RowBindingContext.Provider>
        );
      })}
      {pageSize > 0 && capped.length > pageSize && (
        <div className="apb-repeat-pager">
          <span>
            {start + 1}–{Math.min(start + pageSize, capped.length)} / {capped.length}
          </span>
          <button type="button" disabled={start === 0} onClick={() => setOffset(Math.max(0, start - pageSize))}>
            {t('common.previous', { defaultValue: 'Previous' })}
          </button>
          <button type="button" disabled={start + pageSize >= capped.length} onClick={() => setOffset(start + pageSize)}>
            {t('common.next', { defaultValue: 'Next' })}
          </button>
        </div>
      )}
      {rows.length > limit && (
        <div className="apb-repeat-state" role="status">
          {t('editor.repeatTruncated', { defaultValue: 'Showing {{shown}} of {{all}}.', shown: limit, all: rows.length })}
        </div>
      )}
    </div>
  );
};
