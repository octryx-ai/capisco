import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { AppIcon } from '../../utils/AppIcon';
import { activeMappingItems, cachedMappingItems, useMappingItems } from '../../services/mappingListCache';
import { serverError } from '../../utils/serverError';
import { useOptionalNavigate } from '../../hooks/useOptionalNavigate';
import { internalPageLink } from '../../utils/pageLink';
import { followInWindow, opensWindow as opensWindowConfig } from '../../utils/pageWindow';
import { setPageParam } from '../../utils/pageParams';
import { useVizTheme } from '../../viz';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';

/**
 * List widget (repeater): one row per record from title, subtitle and right-hand value templates with ${field}
 * placeholders. The preferred data path is properties.queryName, a named page query run and reloaded centrally.
 */

const TONES = ['critical', 'serious', 'warning', 'good'];

const parseLink = (raw: unknown): any => {
  if (!raw) return null;
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
};

const SAMPLE_ROWS = [
  { id: '1', title: 'Order 1001', subtitle: 'Online - Chicago', value: '1,250.00 EUR' },
  { id: '2', title: 'Order 1002', subtitle: 'Store - Osaka', value: '89.90 EUR' },
  { id: '3', title: 'Order 1003', subtitle: 'Online - Lyon', value: '3,400.00 EUR' }
];

/**
 * A row reads its icon and icon colour from these fixed field names, which mapping lists use anyway and a query can
 * alias to. A row without them shows no icon.
 */
const ICON_FIELD = 'iconName';
const ICON_COLOR_FIELD = 'iconColor';

export const ListComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const queryName: string = props.queryName || '';
  const datasetId = component.dataset;
  const ownQuery: string = props.query || '';
  const limit = (() => {
    const n = parseInt(props.dataLimit || '100', 10);
    return Number.isNaN(n) || n <= 0 ? 100 : n;
  })();

  // Path 3: mapping list. Checked first - whoever names a list wants the
  // list; a query beside it would be a configuration error, and silently
  // letting the query win helps nobody.
  const mappingListId: string = props.mappingListId || '';
  const useList = !!mappingListId;

  // The shared hook instead of a load of its own: it holds the subscription and
  // asks again while the list is still missing. With its own one-shot load the
  // tile stayed empty for the rest of the session after a single lost request,
  // while the tiles beside it had long since shown their labels.
  const listItems = useMappingItems(useList ? mappingListId : '');
  // This tile shows the LIST itself: only active entries, in the editor's
  // order. The service deliberately returns raw data - when resolving a single
  // value a disabled entry still has to match, because the data still contains
  // the code.
  const listRows = useMemo(() => (useList ? (activeMappingItems(listItems) as any[]) : []), [useList, listItems]);
  // "Not here yet" instead of "empty": an empty list and a list that has not
  // arrived look the same to the reader, and only one of them is true.
  const listLoading = useList && cachedMappingItems(mappingListId) === undefined;

  // Path 1: named page query
  const pageQuery = usePageQuery(useList ? '' : queryName);
  const useNamed = !useList && !!queryName && pageQuery.exists;

  // Path 2: a dataset query of its own
  const [ownRows, setOwnRows] = useState<any[]>([]);
  const [ownLoading, setOwnLoading] = useState(false);
  const [ownError, setOwnError] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);

  const loadOwn = useCallback(
    async (force?: boolean) => {
      if (useNamed || useList) return;
      if (!datasetId || !ownQuery) {
        setOwnRows([]);
        setOwnError(null);
        return;
      }
      const listenSource = props.listenTo || 'capiscoSelectedRow';
      const selectedRow = (window as any)[listenSource] || null;
      const resolved = sqlFor(ownQuery, selectedRow);
      if (!force && resolved === lastQueryRef.current) return;
      lastQueryRef.current = resolved;
      try {
        setOwnLoading(true);
        setOwnError(null);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true) },
          body: JSON.stringify({ query: resolved, limit }),
          credentials: 'include'
        });
        if (!resp.ok) throw await serverError(resp);
        const result = await resp.json();
        setOwnRows(Array.isArray(result.rows) ? result.rows : []);
      } catch (err) {
        setOwnError(t('widget.list.loadFailed', { defaultValue: 'The list data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err)));
        setOwnRows([]);
      } finally {
        setOwnLoading(false);
      }
    },
    [useNamed, useList, datasetId, ownQuery, limit, props.listenTo]
  );

  useEffect(() => {
    loadOwn(true);
  }, [loadOwn]);

  // Path 2: react to selection, filter and data changes
  useEffect(() => {
    // A mapping list depends on no selection and no filter - there is nothing
    // to reload for it.
    if (useNamed || useList) return;
    const onRowSelected = (event: Event) => {
      const detail = (event as CustomEvent).detail || {};
      // Its own selection is not a reason to reload
      if (detail.componentId && detail.componentId === component.id) return;
      loadOwn(false);
    };
    const hard = () => loadOwn(true);
    document.addEventListener('row-selected', onRowSelected as EventListener);
    document.addEventListener('appbuilder-filters-changed', hard);
    document.addEventListener('appbuilder-data-changed', hard);
    return () => {
      document.removeEventListener('row-selected', onRowSelected as EventListener);
      document.removeEventListener('appbuilder-filters-changed', hard);
      document.removeEventListener('appbuilder-data-changed', hard);
    };
  }, [useNamed, useList, loadOwn, component.id]);

  const rawRows = useList ? listRows : useNamed ? pageQuery.data : ownRows;
  const loading = useList ? listLoading : useNamed ? pageQuery.loading : ownLoading;
  const error = useList ? null : useNamed ? pageQuery.error : ownError;

  // Truncate large result sets instead of overwhelming the browser
  const rows = useMemo(() => {
    // The sample rows carry the fields of a record and do not fit any mapping
    // list - in the editor there would be three empty rows. So whoever chose a
    // list gets either its entries or the empty text, never invented ones.
    const example = editMode && !useList ? SAMPLE_ROWS : [];
    const base = rawRows.length > 0 ? rawRows : example;
    return base.slice(0, limit);
  }, [rawRows, editMode, useList, limit]);

  const truncated = rawRows.length > limit;

  const [selectedIndex, setSelectedIndex] = useState<number>(-1);

  const titleTemplate: string = props.titleTemplate || '';
  const subtitleTemplate: string = props.subtitleTemplate || '';
  const valueTemplate: string = props.valueTemplate || '';
  const showDividers = props.showDividers !== 'false';
  const toneField: string = props.toneField || '';
  const wrap = props.wrap === 'true';
  const link = useMemo(() => parseLink(props.link), [props.link]);
  const navigate = useOptionalNavigate();
  const theme = useVizTheme();
  // The empty text is the normal case on this path as soon as a list is empty
  // or does not arrive - so, like any user-facing text, it goes through i18n.
  const emptyText = resolveI18n(props.emptyText, t) || t('list.empty', { defaultValue: 'No entries' });
  const title = resolveI18n(component.content, t);

  const handleSelect = (row: any, index: number) => {
    setSelectedIndex(index);
    if (editMode) return;
    (window as any).capiscoSelectedRow = row;
    (window as any).capiscoSelectedRows = [row];
    (window as any).capiscoSelectedRowOwner = component.id;
    document.dispatchEvent(
      new CustomEvent('row-selected', {
        detail: { data: row, componentId: component.id }
      })
    );
    const href = link ? internalPageLink(link, row) : null;
    // A link to the page the list stands on filters it in place: the row's values become page parameters (as a button's
    // setParams) - no navigation, so the page is not opened a second time in the sidebar.
    if (href && link && Number(link.pageId) === Number((window as any).appBuilderPageId) && !opensWindowConfig(link)) {
      const target = new URLSearchParams(href.split('?')[1] || '');
      for (const name of Object.keys({ ...(link.params || {}), ...(link.constParams || {}) })) setPageParam(name, target.get(name) ?? '');
      return;
    }
    if (href && !followInWindow(link, href, titleTemplate ? resolveAll(titleTemplate, row) : undefined)) navigate(href);
  };

  // Fallback title when no template is configured: the record's first field
  const fallbackField = rows.length > 0 ? Object.keys(rows[0])[0] : '';

  if (props.layout === 'chips') {
    return (
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {title && <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--apb-text, #4a5058)' }}>{title}</div>}
        {error && <div style={{ fontSize: '12px', color: '#9d2525' }}>{error}</div>}
        {!loading && !error && rows.length === 0 && <div style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>{emptyText}</div>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {rows.map((row, index) => {
            const text = titleTemplate ? resolveAll(titleTemplate, row) : fallbackField ? String(row[fallbackField] ?? '') : '';
            const extra = subtitleTemplate ? resolveAll(subtitleTemplate, row) : '';
            const tone = toneField && row ? String(row[toneField] ?? '').toLowerCase() : '';
            const colour = TONES.includes(tone) ? (theme.status as Record<string, string>)[tone] : '';
            const href = link ? internalPageLink(link, row) : null;
            const chipLabel = extra ? `${text} · ${extra}` : text;
            return (
              <span
                key={index}
                data-tone={tone || 'neutral'}
                role={href ? 'link' : undefined}
                tabIndex={href ? 0 : undefined}
                title={chipLabel}
                onClick={href ? () => handleSelect(row, index) : undefined}
                onKeyDown={
                  href
                    ? e => {
                        if (e.key === 'Enter') handleSelect(row, index);
                      }
                    : undefined
                }
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderRadius: 'var(--apb-radius-sm)',
                  padding: '2px 8px',
                  maxWidth: '100%',
                  minWidth: 0,
                  overflow: 'hidden',
                  boxSizing: 'border-box',
                  fontSize: '12px',
                  fontWeight: 500,
                  whiteSpace: 'nowrap',
                  cursor: href ? 'pointer' : 'default',
                  color: colour || 'var(--apb-text, #4a5058)',
                  background: colour ? `color-mix(in srgb, ${colour} 14%, transparent)` : 'var(--apb-surface, #ffffff)',
                  border: colour ? '1px solid transparent' : '1px solid var(--apb-border, #e8e9ec)'
                }}
              >
                <span aria-hidden style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'currentColor', flexShrink: 0 }} />
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {text}
                  {extra && <span style={{ opacity: 0.8 }}> · {extra}</span>}
                </span>
                {href && (
                  <span aria-hidden style={{ flexShrink: 0 }}>
                    →
                  </span>
                )}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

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
          {t('list.loading', { defaultValue: 'Loading data...' })}
        </div>
      )}
      {!loading && !error && rows.length === 0 && <div style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>{emptyText}</div>}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {rows.map((row, index) => {
          const rowTitle = titleTemplate ? resolveAll(titleTemplate, row) : fallbackField ? String(row[fallbackField] ?? '') : '';
          const rowSubtitle = subtitleTemplate ? resolveAll(subtitleTemplate, row) : '';
          const rowValue = valueTemplate ? resolveAll(valueTemplate, row) : '';
          const isSelected = index === selectedIndex;
          // Icon from the row itself (see ICON_FIELD). The colour comes from
          // the data and may therefore be fixed - it colours only the icon,
          // not a surface with text on it.
          const symbol = row ? row[ICON_FIELD] : undefined;
          const rowIconColor = row ? row[ICON_COLOR_FIELD] : undefined;
          const tone = toneField && row ? String(row[toneField] ?? '').toLowerCase() : '';
          const stripe = toneField ? (TONES.includes(tone) ? (theme.status as Record<string, string>)[tone] : 'var(--apb-border, #e8e9ec)') : '';
          const cut: React.CSSProperties = wrap ? { overflowWrap: 'anywhere' } : { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
          return (
            <div
              key={index}
              onClick={() => handleSelect(row, index)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '8px 12px',
                borderLeft: stripe ? `5px solid ${stripe}` : undefined,
                cursor: 'pointer',
                backgroundColor: isSelected ? 'var(--cs-accent-soft)' : 'transparent',
                color: isSelected ? 'var(--apb-heading)' : 'var(--apb-text, #4a5058)',
                borderBottom: showDividers && index < rows.length - 1 ? '1px solid var(--apb-border-row)' : 'none'
              }}
            >
              {symbol && (
                <span style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center' }}>
                  <AppIcon icon={String(symbol)} size={14} color={rowIconColor ? String(rowIconColor) : undefined} />
                </span>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '14px',
                    fontWeight: 500,
                    color: 'var(--apb-heading, #16181d)',
                    ...cut
                  }}
                >
                  {rowTitle}
                </div>
                {rowSubtitle && (
                  <div
                    style={{
                      fontSize: wrap ? '12px' : '11px',
                      color: 'var(--apb-muted, #656c7a)',
                      marginTop: '2px',
                      ...cut
                    }}
                  >
                    {rowSubtitle}
                  </div>
                )}
              </div>
              {rowValue && <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--apb-text, #4a5058)', flexShrink: 0 }}>{rowValue}</div>}
              {link && (
                <span aria-hidden style={{ flexShrink: 0, color: 'var(--apb-primary, #2f5ba8)', fontSize: '12px' }}>
                  →
                </span>
              )}
            </div>
          );
        })}
        {truncated && (
          <div style={{ padding: '6px 12px', fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>
            {t('widget.entriesLimited', {
              defaultValue: 'Display limited to {{shown}} entries ({{all}} delivered)',
              shown: limit,
              all: rawRows.length
            })}
          </div>
        )}
      </div>
    </div>
  );
};
