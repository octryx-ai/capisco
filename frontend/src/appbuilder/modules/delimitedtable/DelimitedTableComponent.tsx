import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n, substituteVars, substituteVarsInTitle } from '../../utils/textResolve';
import { DelimitedColumn, parseDelimited } from './parse';
import { usePageQuery } from '../../hooks/usePageData';
import { parseCsv } from '../../utils/csv';
import { usePagePresentation } from '../../utils/usePagePresentation';
import { inheritFormat } from '../../utils/formatProfiles';
import { ReferenceValue } from '../../components/common/ReferenceValue';
import { csvColumns, readColumns, valueText, ValueColumn } from './presentation';

const CSV_COLUMN_PAGE_SIZE = 30;
const CSV_MAX_ROWS = 100;

/**
 * A table built from ONE field value. The source is not a record of its own but a value from the selected
 * row (properties.value, e.g. "${result}"), which is split into rows and fields.
 */
const pagerButton = (disabled: boolean): React.CSSProperties => ({
  padding: '2px 10px',
  fontSize: '12px',
  borderRadius: 'var(--apb-radius-sm)',
  border: '1px solid var(--apb-border, #e8e9ec)',
  background: 'var(--apb-surface, #ffffff)',
  color: 'var(--apb-text, #4a5058)',
  cursor: disabled ? 'default' : 'pointer',
  opacity: disabled ? 0.5 : 1
});

export const DelimitedTableComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t, i18n } = useTranslation();
  const presentation = usePagePresentation();
  const language = i18n?.resolvedLanguage || i18n?.language || 'en';
  const [selectedRow, setSelectedRow] = useState<any>(null);

  const listenTo = component.properties?.listenTo || 'capiscoSelectedRow';
  const columns = useMemo(() => readColumns(component.properties?.columns), [component.properties?.columns]);

  // Listen to the row selection of this page's tables
  useEffect(() => {
    if (component.properties?.queryName) return;
    const read = () => setSelectedRow((window as any)[listenTo] || null);
    read();
    const handler = () => read();
    document.addEventListener('row-selected', handler);
    const interval = setInterval(read, 1000);
    return () => {
      document.removeEventListener('row-selected', handler);
      clearInterval(interval);
    };
  }, [listenTo, component.properties?.queryName]);

  const query = usePageQuery(component.properties?.queryName || null);
  const sourceRow = query.exists ? (query.loading || query.error ? null : query.row) : selectedRow;
  const csv = component.properties?.format === 'csv';
  const sourceValue = substituteVars(component.properties?.value || '', sourceRow);
  const csvTable = useMemo(() => {
    if (!csv) return null;
    const value = sourceValue;
    const parsed = value && value.trim() ? parseCsv(value) : [];
    if (parsed.length === 0) return { columns: [] as DelimitedColumn[], rows: [] as Record<string, string>[], totalColumns: 0, totalRows: 0 };
    const header = parsed[0];
    const allColumns = csvColumns(header, columns, presentation.formatProfiles || {}, component.properties?.defaultFormatProfileId);
    const body = parsed.slice(1).filter(line => line.some(cell => cell.trim()));
    return {
      columns: allColumns.filter(c => !c.hidden),
      rows: body.slice(0, CSV_MAX_ROWS).map(line => Object.fromEntries(allColumns.map((c, i) => [c.name, (line[i] ?? '').trim()]))),
      totalColumns: allColumns.filter(c => !c.hidden).length,
      totalRows: body.length
    };
  }, [csv, sourceValue, columns, presentation.formatProfiles, component.properties?.defaultFormatProfileId]);

  const rows = useMemo(() => {
    if (csvTable) return csvTable.rows;
    const template = component.properties?.value || '';
    const value = editMode && !sourceRow ? 'Example A;1;active|Example B;2;locked' : substituteVars(template, sourceRow);
    return parseDelimited(value, component.properties?.lineSeparator, component.properties?.fieldSeparator, columns);
  }, [csvTable, component.properties?.value, component.properties?.lineSeparator, component.properties?.fieldSeparator, columns, sourceRow, editMode]);
  const pageSizeSetting = Number(component.properties?.columnPageSize);
  const columnPageSize =
    Number.isFinite(pageSizeSetting) && pageSizeSetting > 0 ? Math.min(100, Math.max(1, Math.floor(pageSizeSetting))) : CSV_COLUMN_PAGE_SIZE;
  const paged = component.properties?.columnNavigation !== 'scroll';
  const columnPages = csvTable && paged ? Math.max(1, Math.ceil(csvTable.totalColumns / columnPageSize)) : 1;
  const [columnPage, setColumnPage] = useState(0);
  // A different table (other artifact, other size) starts again at its first columns.
  useEffect(() => {
    setColumnPage(0);
  }, [sourceValue, sourceRow?.artifactId, component.properties?.queryName, csvTable?.totalColumns, columnPageSize]);
  const page = Math.min(columnPage, columnPages - 1);
  const shownColumns: ValueColumn[] = csvTable
    ? paged
      ? csvTable.columns.slice(page * columnPageSize, (page + 1) * columnPageSize)
      : csvTable.columns
    : columns.filter(c => !c.hidden).map(c => inheritFormat(c, presentation.formatProfiles || {}));
  const hideWhenEmpty = component.properties?.hideWhenEmpty === true || component.properties?.hideWhenEmpty === 'true';

  const title = substituteVarsInTitle(resolveI18n(component.content, t), sourceRow);
  if (!editMode && hideWhenEmpty && rows.length === 0 && !query.loading && !query.error) return null;

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
      {title && <div style={{ fontSize: '14px', fontWeight: 600, padding: '8px 10px', color: 'var(--apb-heading, #16181d)' }}>{title}</div>}
      {query.exists && query.loading ? (
        <div role="status" style={{ padding: 10 }}>
          {t('common.loading', { defaultValue: 'Loading…' })}
        </div>
      ) : query.exists && query.error ? (
        <div role="alert" style={{ padding: 10 }}>
          {t('delimitedtable.loadFailed', { defaultValue: 'The table could not be loaded.' })}
          <button
            type="button"
            onClick={() => {
              void query.run({ force: true }).catch(() => undefined);
            }}
            style={pagerButton(false)}
          >
            {t('assistant.retry', { defaultValue: 'Retry' })}
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div style={{ padding: '10px', fontSize: '14px', color: 'var(--apb-muted, #656c7a)' }}>
          {sourceRow
            ? t('table.noDataForSelection', { defaultValue: 'No data available for this selection' })
            : t('table.selectRow', { defaultValue: 'Please select a row' })}
        </div>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
          <thead>
            <tr>
              {shownColumns.map(column => (
                <th
                  key={column.name}
                  style={{
                    textAlign: column.align || (column.format === 'number' ? 'right' : 'left'),
                    padding: '6px 10px',
                    borderBottom: '1px solid var(--apb-border, #e8e9ec)',
                    color: 'var(--apb-muted, #656c7a)',
                    fontWeight: 600,
                    whiteSpace: 'nowrap'
                  }}
                >
                  {resolveI18n(column.label || column.name, t)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {shownColumns.map(column => (
                  <td
                    key={column.name}
                    style={{
                      padding: '6px 10px',
                      borderBottom: '1px solid var(--apb-border, #e8e9ec)',
                      textAlign: column.align || (column.format === 'number' ? 'right' : 'left'),
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    {column.mappingListId ? (
                      <ReferenceValue value={row[column.name]} mappingListId={column.mappingListId} options={column} />
                    ) : (
                      valueText(row[column.name], column, language, component.properties?.timeZone, row)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {csvTable && rows.length > 0 && (columnPages > 1 || csvTable.totalRows > csvTable.rows.length) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            padding: '6px 10px',
            fontSize: '12px',
            color: 'var(--apb-muted, #656c7a)'
          }}
        >
          {columnPages > 1 && (
            <>
              <button type="button" onClick={() => setColumnPage(Math.max(0, page - 1))} disabled={page === 0} style={pagerButton(page === 0)}>
                {t('common.previous', { defaultValue: 'Previous' })}
              </button>
              <span>
                {t('widget.delimited.columnRange', {
                  defaultValue: 'Columns {{from}}–{{to}} of {{total}}',
                  from: page * columnPageSize + 1,
                  to: page * columnPageSize + shownColumns.length,
                  total: csvTable.totalColumns
                })}
              </span>
              <button
                type="button"
                onClick={() => setColumnPage(Math.min(columnPages - 1, page + 1))}
                disabled={page >= columnPages - 1}
                style={pagerButton(page >= columnPages - 1)}
              >
                {t('common.next', { defaultValue: 'Next' })}
              </button>
            </>
          )}
          {csvTable.totalRows > csvTable.rows.length && (
            <span>
              {t('widget.delimited.rowsTruncated', {
                defaultValue: 'Showing {{rows}} of {{allRows}} rows.',
                rows: csvTable.rows.length,
                allRows: csvTable.totalRows
              })}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
