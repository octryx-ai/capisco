import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';

/**
 * Field/value table for a single record.
 *
 * Data context:
 *  Path 1: properties.queryName -> named page query, first row
 *  Path 2: component.dataset + properties.query -> first row, reloading on
 *         row-selected / appbuilder-filters-changed / appbuilder-data-changed
 *  otherwise: the currently selected row (properties.listenTo)
 *
 * properties.fields (JSON) configures the field list and their labels:
 *   [{"field":"amount","label":"Amount","template":"${amount} ${currency}"},"currency"]
 * Without a configuration the record's fields are listed automatically
 * (limited to properties.dataLimit).
 */

const SAMPLE_ROW = {
  order_id: 'ord_1001',
  amount: 1250.5,
  currency: 'EUR',
  channel: 'Online',
  customer_country: 'US'
};

interface FieldDef {
  field: string;
  label?: string;
  template?: string;
}

const parseFields = (raw: any): FieldDef[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry: any) => {
        if (typeof entry === 'string') return { field: entry };
        if (entry && typeof entry === 'object' && entry.field) {
          return { field: String(entry.field), label: entry.label, template: entry.template };
        }
        return null;
      })
      .filter(Boolean) as FieldDef[];
  } catch {
    return [];
  }
};

const formatValue = (value: any): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

export const KeyValueComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const queryName: string = props.queryName || '';
  const datasetId = component.dataset;
  const ownQuery: string = props.query || '';
  const limit = (() => {
    const n = parseInt(props.dataLimit || '100', 10);
    return Number.isNaN(n) || n <= 0 ? 100 : n;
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
  const [ownLoading, setOwnLoading] = useState(false);
  const [ownError, setOwnError] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);

  const loadOwn = useCallback(
    async (force?: boolean) => {
      if (useNamed || !datasetId || !ownQuery) return;
      const listenSource = props.listenTo || 'capiscoSelectedRow';
      const resolved = sqlFor(ownQuery, (window as any)[listenSource] || null);
      if (!force && resolved === lastQueryRef.current) return;
      lastQueryRef.current = resolved;
      try {
        setOwnLoading(true);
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
        setOwnError(t('widget.loadFailed', { defaultValue: 'The data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err)));
        setOwnRow(null);
      } finally {
        setOwnLoading(false);
      }
    },
    [useNamed, datasetId, ownQuery, props.listenTo]
  );

  useEffect(() => {
    loadOwn(true);
  }, [loadOwn]);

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
    let row: any;
    if (useNamed) row = pageQuery.row;
    else if (datasetId && ownQuery) row = ownRow;
    else row = selectedRow;
    if (!row && editMode) return SAMPLE_ROW;
    return row;
  }, [useNamed, pageQuery.row, datasetId, ownQuery, ownRow, selectedRow, editMode]);

  const configured = useMemo(() => parseFields(props.fields), [props.fields]);

  // Without a field list, derive them from the record automatically (limited)
  const fields: FieldDef[] = useMemo(() => {
    if (configured.length > 0) return configured.slice(0, limit);
    if (!dataRow) return [];
    return Object.keys(dataRow)
      .slice(0, limit)
      .map(k => ({ field: k }));
  }, [configured, dataRow, limit]);

  const showEmpty = props.showEmpty !== 'false';
  const labelWidth = props.labelWidth || '40%';
  const striped = props.striped !== 'false';
  const loading = useNamed ? pageQuery.loading : ownLoading;
  const error = useNamed ? pageQuery.error : ownError;
  const title = resolveI18n(component.content, t);
  const needsInput = useNamed && pageQuery.needsInput && pageQuery.needsInput.length > 0
    ? t('pageQuery.needsInputHint', { defaultValue: 'Fill in {{fields}} to load the data.', fields: pageQuery.needsInput.join(', ') })
    : '';
  const emptyText = needsInput || resolveI18n(props.emptyText, t) || t('widget.keyvalue.noRecord', { defaultValue: 'No record selected' });

  const rows = fields
    .map(def => {
      const value = def.template ? resolveAll(def.template, dataRow) : formatValue(dataRow ? dataRow[def.field] : undefined);
      return {
        label: resolveI18n(def.label, t) || def.field,
        value
      };
    })
    .filter(entry => showEmpty || (entry.value !== '' && entry.value !== null));

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--apb-surface, #ffffff)',
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius)',
        overflow: 'hidden'
      }}
    >
      {title && (
        <div
          style={{
            fontSize: '14px',
            fontWeight: 600,
            color: 'var(--apb-text, #4a5058)',
            padding: '8px 12px',
            borderBottom: '1px solid var(--apb-border, #e8e9ec)',
            flexShrink: 0
          }}
        >
          {title}
        </div>
      )}
      {error && <div style={{ padding: '8px 12px', fontSize: '12px', color: 'var(--cs-danger-ink)' }}>{error}</div>}
      {loading && !error && (
        <div style={{ padding: '8px 12px', fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>
          {t('widget.loadingData', { defaultValue: 'Loading data...' })}
        </div>
      )}
      {!loading && !error && (!dataRow || rows.length === 0) && (
        <div style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>{emptyText}</div>
      )}
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
        {dataRow && rows.length > 0 && (
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <tbody>
              {rows.map((entry, i) => (
                <tr
                  key={i}
                  style={{ backgroundColor: striped && i % 2 === 1 ? 'var(--apb-surface-sunken, #f9fafb)' : 'transparent', color: 'var(--apb-text, #4a5058)' }}
                >
                  <td
                    style={{
                      width: labelWidth,
                      padding: '6px 12px',
                      fontSize: '12px',
                      color: 'var(--apb-muted, #656c7a)',
                      verticalAlign: 'top',
                      borderBottom: '1px solid var(--apb-border-row)',
                      wordBreak: 'break-word'
                    }}
                  >
                    {entry.label}
                  </td>
                  <td
                    style={{
                      padding: '6px 12px',
                      fontSize: '14px',
                      color: 'var(--apb-heading, #16181d)',
                      verticalAlign: 'top',
                      borderBottom: '1px solid var(--apb-border-row)',
                      wordBreak: 'break-word'
                    }}
                  >
                    {entry.value === '' ? '-' : entry.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
