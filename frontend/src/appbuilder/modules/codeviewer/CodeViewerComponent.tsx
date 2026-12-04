import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveAll, resolveAllSql, resolveI18n } from '../../utils/textResolve';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';

/**
 * Code display (read-only): monospace rendering with line numbers and horizontal scrolling. Deliberately
 * without a syntax highlighting library.
 */


const SAMPLE_CODE = [
  'app:',
  '  name: "demo"',
  '  port: 8080',
  '  features:',
  '    - search',
  '    - export'
].join('\n');

export const CodeViewerComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const queryName: string = props.queryName || '';
  const datasetId = component.dataset;
  const ownQuery: string = props.query || '';
  const maxLines = (() => {
    const n = parseInt(props.maxLines || '2000', 10);
    return Number.isNaN(n) || n <= 0 ? 2000 : n;
  })();

  // Path 1
  const pageQuery = usePageQuery(queryName);
  const useNamed = !!queryName && pageQuery.exists;

  // Selection
  const [selectedRow, setSelectedRow] = useState<any>(null);
  useEffect(() => {
    const listenSource = props.listenTo || 'capiscoSelectedRow';
    const read = () => setSelectedRow((window as any)[listenSource] || null);
    read();
    const onRowSelected = (event: Event) => {
      const detail = (event as CustomEvent).detail || {};
      if (detail.data) setSelectedRow(detail.data);
    };
    document.addEventListener('row-selected', onRowSelected as EventListener);
    document.addEventListener('appbuilder-filters-changed', read);
    document.addEventListener('appbuilder-data-changed', read);
    return () => {
      document.removeEventListener('row-selected', onRowSelected as EventListener);
      document.removeEventListener('appbuilder-filters-changed', read);
      document.removeEventListener('appbuilder-data-changed', read);
    };
  }, [props.listenTo]);

  // Path 2
  const [ownRow, setOwnRow] = useState<any>(null);
  const [ownError, setOwnError] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);

  const loadOwn = useCallback(async (force?: boolean) => {
    if (useNamed || !datasetId || !ownQuery) return;
    const listenSource = props.listenTo || 'capiscoSelectedRow';
    const resolved = sqlFor(ownQuery, (window as any)[listenSource] || null);
    if (!force && resolved === lastQueryRef.current) return;
    lastQueryRef.current = resolved;
    try {
      setOwnError(null);
      const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
        method: 'POST',
        headers: { ...getAuthHeaders(true) },
        body: JSON.stringify({ query: resolved, limit: 1 }),
        credentials: 'include'
      });
      if (!resp.ok) throw await serverError(resp);
      const result = await resp.json();
      const rows = Array.isArray(result.rows) ? result.rows : [];
      setOwnRow(rows.length > 0 ? rows[0] : null);
    } catch (err) {
      setOwnError(t('widget.codeviewer.loadFailed', { defaultValue: 'The content could not be loaded: ' })
        + (err instanceof Error ? err.message : String(err)));
      setOwnRow(null);
    }
     
  }, [useNamed, datasetId, ownQuery, props.listenTo]);

  useEffect(() => { loadOwn(true); }, [loadOwn]);

  useEffect(() => {
    if (useNamed || !datasetId || !ownQuery) return;
    const soft = () => loadOwn(false);
    const hard = () => loadOwn(true);
    document.addEventListener('row-selected', soft);
    document.addEventListener('appbuilder-filters-changed', hard);
    document.addEventListener('appbuilder-data-changed', hard);
    return () => {
      document.removeEventListener('row-selected', soft);
      document.removeEventListener('appbuilder-filters-changed', hard);
      document.removeEventListener('appbuilder-data-changed', hard);
    };
  }, [useNamed, datasetId, ownQuery, loadOwn]);

  const dataRow = useMemo(() => {
    if (useNamed) return pageQuery.row;
    if (datasetId && ownQuery) return ownRow;
    return selectedRow;
  }, [useNamed, pageQuery.row, datasetId, ownQuery, ownRow, selectedRow]);

  const field: string = props.field || '';
  const codeTemplate: string = props.code || component.content || '';

  const code = useMemo(() => {
    if (field) {
      const v = dataRow ? dataRow[field] : undefined;
      if (v === undefined || v === null) return editMode ? SAMPLE_CODE : '';
      return typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v);
    }
    const resolvedText = resolveAll(codeTemplate, dataRow);
    if (!resolvedText && editMode) return SAMPLE_CODE;
    return resolvedText;
  }, [field, dataRow, codeTemplate, editMode]);

  const allLines = code.length > 0 ? code.replace(/\r\n/g, '\n').split('\n') : [];
  const lines = allLines.slice(0, maxLines);
  const truncated = allLines.length > lines.length;

  const showLineNumbers = props.showLineNumbers !== 'false';
  const wrap = props.wrap === 'true';
  const fontSize = props.fontSize || '12px';
  const language = props.language || '';
  const title = resolveI18n(props.title, t);
  const error = useNamed ? pageQuery.error : ownError;
  const gutterWidth = `${String(lines.length).length + 1}ch`;

  return (
    <div style={{
      width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
      color: 'var(--apb-heading)',
      backgroundColor: 'var(--apb-surface-sunken)', border: '1px solid var(--apb-border, #e8e9ec)', borderRadius: 'var(--apb-radius)', overflow: 'hidden'
    }}>
      {(title || language) && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
          padding: '6px 10px', borderBottom: '1px solid var(--apb-border)',
      color: 'var(--apb-heading)',
      backgroundColor: 'var(--apb-surface-alt)', flexShrink: 0
        }}>
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--apb-heading, #16181d)' }}>{title}</span>
          {language && (
            <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{language}</span>
          )}
        </div>
      )}
      {error && <div style={{ padding: '8px 10px', fontSize: '12px', color: 'var(--cs-danger-ink)' }}>{error}</div>}
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
        {lines.length === 0 && !error && (
          <div style={{ padding: '8px 10px', fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>
            {resolveI18n(props.emptyText, t) || t('widget.codeviewer.noContent', { defaultValue: 'No content' })}
          </div>
        )}
        {lines.length > 0 && (
          <table style={{ borderCollapse: 'collapse', width: '100%' }}>
            <tbody>
              {lines.map((line, i) => (
                <tr key={i}>
                  {showLineNumbers && (
                    <td style={{
                      width: gutterWidth, minWidth: gutterWidth,
                      padding: '0 8px 0 10px', textAlign: 'right',
                      color: 'var(--apb-muted, #656c7a)', fontSize, lineHeight: '18px', fontVariantNumeric: 'tabular-nums', userSelect: 'none',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      verticalAlign: 'top', borderRight: '1px solid var(--apb-border, #e8e9ec)', backgroundColor: 'var(--apb-surface-alt, #f3f4f6)'
                    }}>
                      {i + 1}
                    </td>
                  )}
                  <td style={{
                    padding: '0 10px', fontSize, lineHeight: '18px', color: 'var(--apb-heading, #16181d)',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    whiteSpace: wrap ? 'pre-wrap' : 'pre',
                    wordBreak: wrap ? 'break-word' : 'normal',
                    verticalAlign: 'top'
                  }}>
                    {line === '' ? ' ' : line}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {truncated && (
          <div style={{ padding: '6px 10px', fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>
            {t('widget.linesLimited', {
              defaultValue: 'Display limited to {{shown}} lines ({{all}} present)',
              shown: maxLines,
              all: allLines.length
            })}
          </div>
        )}
      </div>
    </div>
  );
};
