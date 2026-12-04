import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveI18n } from '../../utils/textResolve';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';

/**
 * JSON viewer: shows an object as an expandable tree. Data source (properties.source): - 'selection'
 * (default): the currently selected row (window.capiscoSelectedRow or properties.listenTo), updated on
 * 'row-selected' - otherwise: the name of a named page query (path 1) -> first row - fallback (path 2):
 * component.dataset + properties.query -> first row, reloaded on row-selected / appbuilder-filters-changed
 * / appbuilder-data-changed properties.field: optionally a field whose content is parsed as JSON (e.g. a
 * column holding JSON text).
 */

const SAMPLE_OBJECT = {
  order_id: 'ord_1001',
  amount: 1250.5,
  currency: 'EUR',
  express: false,
  customer: { name: 'Example Inc.', country: 'US', segment: 'B2B' },
  ratings: [12, 48, 91],
  reason: null
};

const COLOR_KEY = 'var(--apb-heading, #16181d)';
const COLOR_STRING = 'var(--cs-ok-ink, #165e38)';
const COLOR_NUMBER = 'var(--cs-accent, #2d72d2)';
const COLOR_BOOL = 'var(--cs-warn-ink, #8a4f0c)';
const COLOR_NULL = 'var(--apb-muted, #656c7a)';

const isContainer = (v: any) => v !== null && typeof v === 'object';

const scalarView = (value: any): { text: string; color: string } => {
  if (value === null || value === undefined) return { text: 'null', color: COLOR_NULL };
  if (typeof value === 'number') return { text: String(value), color: COLOR_NUMBER };
  if (typeof value === 'boolean') return { text: value ? 'true' : 'false', color: COLOR_BOOL };
  return { text: `"${String(value)}"`, color: COLOR_STRING };
};

interface NodeProps {
  name: string;
  value: any;
  depth: number;
  initialDepth: number;
  maxDepth: number;
  childLimit: number;
}

/** Recursive tree node - containers are expandable/collapsible. */
const JsonNode: React.FC<NodeProps> = ({ name, value, depth, initialDepth, maxDepth, childLimit }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(depth < initialDepth);

  if (!isContainer(value)) {
    const sv = scalarView(value);
    return (
      <div style={{ paddingLeft: `${depth * 14}px`, display: 'flex', gap: '6px', lineHeight: '18px' }}>
        <span style={{ color: COLOR_KEY, fontWeight: 500 }}>{name}:</span>
        <span style={{ color: sv.color, wordBreak: 'break-all', fontVariantNumeric: 'tabular-nums' }}>{sv.text}</span>
      </div>
    );
  }

  const isArray = Array.isArray(value);
  const entries: [string, any][] = isArray ? (value as any[]).map((v, i) => [String(i), v]) : Object.keys(value).map(k => [k, (value as any)[k]]);
  const shown = entries.slice(0, childLimit);
  const summary = isArray ? `[${entries.length}]` : `{${entries.length}}`;
  const depthReached = depth + 1 > maxDepth;

  return (
    <div>
      <div
        onClick={() => !depthReached && setOpen(o => !o)}
        style={{
          paddingLeft: `${depth * 14}px`,
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          cursor: depthReached ? 'default' : 'pointer',
          lineHeight: '18px'
        }}
      >
        {!depthReached &&
          (open ? <ChevronDown size={12} style={{ color: 'var(--apb-muted)' }} /> : <ChevronRight size={12} style={{ color: 'var(--apb-muted)' }} />)}
        <span style={{ color: COLOR_KEY, fontWeight: 500 }}>{name}</span>
        <span style={{ color: 'var(--apb-muted, #656c7a)' }}>{summary}</span>
      </div>
      {open &&
        !depthReached &&
        shown.map(([k, v]) => (
          <JsonNode key={k} name={k} value={v} depth={depth + 1} initialDepth={initialDepth} maxDepth={maxDepth} childLimit={childLimit} />
        ))}
      {open && !depthReached && entries.length > shown.length && (
        <div style={{ paddingLeft: `${(depth + 1) * 14}px`, fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>
          {t('widget.jsonviewer.moreHidden', {
            defaultValue: '... {{n}} more entries hidden',
            n: entries.length - shown.length
          })}
        </div>
      )}
    </div>
  );
};

export const JsonViewerComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const source: string = props.source || 'selection';
  const field: string = props.field || '';
  const initialDepth = Math.max(0, parseInt(props.initialDepth || '1', 10) || 0);
  const maxDepth = Math.max(1, parseInt(props.maxDepth || '6', 10) || 6);
  const childLimit = (() => {
    const n = parseInt(props.dataLimit || '100', 10);
    return Number.isNaN(n) || n <= 0 ? 100 : n;
  })();

  // Path 1: source is the name of a page query
  const queryName = source !== 'selection' ? source : '';
  const pageQuery = usePageQuery(queryName);
  const useNamed = !!queryName && pageQuery.exists;

  // Follow the selection (default source)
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
    document.addEventListener('appbuilder-data-changed', read);
    return () => {
      document.removeEventListener('row-selected', onRowSelected as EventListener);
      document.removeEventListener('appbuilder-data-changed', read);
    };
  }, [props.listenTo]);

  // Path 2: the tile's own dataset query (first row)
  const datasetId = component.dataset;
  const ownQuery: string = props.query || '';
  const [ownRow, setOwnRow] = useState<any>(null);
  const [ownError, setOwnError] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);

  const loadOwn = useCallback(
    async (force?: boolean) => {
      if (useNamed || source === 'selection') return;
      if (!datasetId || !ownQuery) return;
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
        setOwnError(t('widget.loadFailed', { defaultValue: 'The data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err)));
        setOwnRow(null);
      }
    },
    [useNamed, source, datasetId, ownQuery, props.listenTo]
  );

  useEffect(() => {
    loadOwn(true);
  }, [loadOwn]);

  useEffect(() => {
    if (useNamed || source === 'selection') return;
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
  }, [useNamed, source, loadOwn]);

  // Determine the object to show
  const target = useMemo(() => {
    let base: any = null;
    if (source === 'selection') base = selectedRow;
    else if (useNamed) base = pageQuery.row;
    else base = ownRow;

    if (!base && editMode) return SAMPLE_OBJECT;
    if (!base) return null;

    if (field) {
      const raw = base[field];
      if (raw === undefined || raw === null) return null;
      if (typeof raw === 'object') return raw;
      try {
        return JSON.parse(String(raw));
      } catch {
        return { [field]: String(raw) };
      }
    }
    return base;
  }, [source, selectedRow, useNamed, pageQuery.row, ownRow, field, editMode]);

  const error = useNamed ? pageQuery.error : ownError;
  const title = resolveI18n(component.content, t);
  const rootLabel = props.rootLabel || 'root';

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
            fontSize: '12px',
            fontWeight: 600,
            color: 'var(--apb-heading, #16181d)',
            backgroundColor: 'var(--apb-surface-alt)',
            padding: '6px 10px',
            borderBottom: '1px solid var(--apb-border, #e8e9ec)',
            flexShrink: 0
          }}
        >
          {title}
        </div>
      )}
      {error && <div style={{ padding: '8px 12px', fontSize: '12px', color: 'var(--cs-danger-ink)' }}>{error}</div>}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          padding: '8px 12px',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: '12px'
        }}
      >
        {!target && !error && (
          <div style={{ color: 'var(--apb-muted, #656c7a)' }}>{resolveI18n(props.emptyText, t) || t('widget.noData', { defaultValue: 'No data' })}</div>
        )}
        {target &&
          (isContainer(target) ? (
            <JsonNode name={rootLabel} value={target} depth={0} initialDepth={Math.max(1, initialDepth)} maxDepth={maxDepth} childLimit={childLimit} />
          ) : (
            <JsonNode name={rootLabel} value={target} depth={0} initialDepth={initialDepth} maxDepth={maxDepth} childLimit={childLimit} />
          ))}
      </div>
    </div>
  );
};
