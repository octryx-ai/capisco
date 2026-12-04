import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import i18next from 'i18next';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveAll, resolveAllSql, resolveI18n } from '../../utils/textResolve';
import { resolveIcon } from '../../utils/AppIcon';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';

/**
 * Icon widget: renders a single icon via resolveIcon, which accepts Lucide names
 * ("ShieldAlert"), react-icons names ("FaShoppingCart") and FontAwesome
 * classes ("fas fa-shopping-cart").
 *
 * The icon specification may contain placeholders (e.g. ${icon_name}), which
 * The data context comes from:
 *  Path 1: properties.queryName -> named page query, first row
 *  Path 2: component.dataset + properties.query -> first row (reloading on
 *         row-selected / appbuilder-filters-changed / appbuilder-data-changed)
 *  otherwise: the currently selected row (properties.listenTo)
 *
 * If properties.clickEvent is set, a click fires a CustomEvent of that
 * name with detail = { componentId, data }.
 */

const t = i18next.t.bind(i18next);

export const IconComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const props = component.properties || {};
  const queryName: string = props.queryName || '';
  const datasetId = component.dataset;
  const ownQuery: string = props.query || '';

  // Path 1
  const pageQuery = usePageQuery(queryName);
  const useNamed = !!queryName && pageQuery.exists;

  // The selection as the default data context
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
  const lastQueryRef = useRef<string | null>(null);

  const loadOwn = useCallback(async (force?: boolean) => {
    if (useNamed || !datasetId || !ownQuery) return;
    const listenSource = props.listenTo || 'capiscoSelectedRow';
    const resolved = sqlFor(ownQuery, (window as any)[listenSource] || null);
    if (!force && resolved === lastQueryRef.current) return;
    lastQueryRef.current = resolved;
    try {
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
    } catch {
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

  const iconSpec = resolveAll(props.icon || component.content || '', dataRow).trim();
  const size = (() => {
    const n = parseInt(props.size || '24', 10);
    return Number.isNaN(n) || n <= 0 ? 24 : n;
  })();
  const color = props.color || 'var(--apb-text)';
  const tooltip = resolveAll(resolveI18n(props.tooltip, t), dataRow);
  const clickEvent: string = props.clickEvent || '';
  const label = resolveAll(resolveI18n(props.label, t), dataRow);

  let resolved = resolveIcon(iconSpec);
  if (!resolved.Component && props.fallbackIcon) {
    resolved = resolveIcon(props.fallbackIcon);
  }
  if (!resolved.Component && editMode) {
    // In the editor, show a neutral placeholder icon
    resolved = resolveIcon('HelpCircle');
  }

  const handleClick = () => {
    if (editMode || !clickEvent) return;
    document.dispatchEvent(new CustomEvent(clickEvent, {
      detail: { componentId: component.id, data: dataRow || null }
    }));
  };

  const Comp = resolved.Component;

  return (
    <div
      onClick={handleClick}
      title={tooltip || undefined}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: label ? '6px' : 0,
        cursor: clickEvent && !editMode ? 'pointer' : 'default'
      }}
    >
      {Comp
        ? (resolved.source === 'lucide'
          ? <Comp size={size} style={{ color }} />
          : <Comp size={size} style={{ color }} />)
        : <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{iconSpec
            ? t('widget.icon.unknown', { defaultValue: 'Icon "{{name}}" is unknown', name: iconSpec })
            : t('widget.icon.none', { defaultValue: 'No icon set' })}</span>}
      {label && <span style={{ fontSize: `${Math.max(11, Math.round(size * 0.55))}px`, color }}>{label}</span>}
    </div>
  );
};
