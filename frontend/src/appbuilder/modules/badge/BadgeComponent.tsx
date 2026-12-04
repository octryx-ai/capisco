import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import i18next from 'i18next';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { resolveIcon } from '../../utils/AppIcon';
import { textColor, useDarkMode } from '../../utils/surface';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';

/**
 * Badge widget (status chip) mapping a raw value to text, colour and icon via properties.mapping, e.g.
 * {"01":{"text":"Blocked","color":"#c02f2f"},"*":{"text":"Unknown"}} with "*" as the default. The value comes from a
 * named page query, the tile's own dataset query, or else the selected row (properties.listenTo).
 */

const t = i18next.t.bind(i18next);

const SAMPLE_ROW = { status: '01', priority: '1', amount: 1250 };

interface MappingEntry {
  text?: string;
  color?: string;
  icon?: string;
  background?: string;
}

const parseMapping = (raw: any): Record<string, MappingEntry> => {
  if (!raw) return {};
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const out: Record<string, MappingEntry> = {};
      Object.keys(parsed).forEach(k => {
        const v = parsed[k];
        // Short form allowed: {"01": "Urgent"} or {"01": "#c02f2f"}
        out[k] = typeof v === 'string'
          ? (v.startsWith('#') ? { color: v } : { text: v })
          : (v || {});
      });
      return out;
    }
  } catch {
    return {};
  }
  return {};
};

/** #rrggbb -> rgba with alpha, for the soft variant. */
const softBackground = (hex: string, alpha = 0.14): string => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 'transparent';
  const int = parseInt(m[1], 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export const BadgeComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const dark = useDarkMode();
  const props = component.properties || {};
  const queryName: string = props.queryName || '';
  const datasetId = component.dataset;
  const ownQuery: string = props.query || '';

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
    let row: any;
    if (useNamed) row = pageQuery.row;
    else if (datasetId && ownQuery) row = ownRow;
    else row = selectedRow;
    if (!row && editMode) return SAMPLE_ROW;
    return row;
  }, [useNamed, pageQuery.row, datasetId, ownQuery, ownRow, selectedRow, editMode]);

  // Determine the raw value: either a field name or a template
  const field: string = props.field || '';
  const valueTemplate: string = props.valueTemplate || component.content || '';
  const rawValue = (() => {
    if (field) {
      const v = dataRow ? dataRow[field] : undefined;
      return v === undefined || v === null ? '' : String(v);
    }
    return resolveAll(valueTemplate, dataRow).trim();
  })();

  const mapping = useMemo(() => parseMapping(props.mapping), [props.mapping]);
  const entry: MappingEntry = mapping[rawValue] || mapping[rawValue.trim()] || mapping['*'] || {};

  const text = resolveI18n(entry.text, t) || rawValue || (resolveI18n(props.defaultText, t) || '');
  const color = entry.color || props.defaultColor || '#656c7a';
  const iconSpec = entry.icon || props.defaultIcon || '';
  const variant = props.variant || 'soft';
  const size = props.size || 'md';

  const pad = size === 'sm' ? '1px 6px' : size === 'lg' ? '4px 10px' : '2px 7px';
  const fontSize = size === 'sm' ? '11px' : size === 'lg' ? '14px' : '12px';
  const iconSize = size === 'sm' ? 11 : size === 'lg' ? 15 : 13;

  /**
   * Without a filled surface the colour carries the text - and the colours come from mapping lists made for
   * a light background. On the dark surface they have to be lightened, otherwise dark red stands on dark
   * grey.
   */
  const textOnBackground = variant === 'solid' ? '#ffffff' : (textColor(color, dark) || color);

  const chipStyle: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: '5px',
    maxWidth: '100%', minWidth: 0, overflow: 'hidden', boxSizing: 'border-box',
    padding: pad, borderRadius: 'var(--apb-radius-sm)', fontSize, fontWeight: 500,
    lineHeight: 1.35, letterSpacing: '0.01em', whiteSpace: 'nowrap',
    ...(variant === 'solid'
      ? { backgroundColor: color, color: '#ffffff', border: `1px solid ${color}` }
      : variant === 'outline'
        ? { backgroundColor: 'transparent', color: textOnBackground, border: `1px solid ${textOnBackground}` }
        : { backgroundColor: entry.background || softBackground(color), color: textOnBackground,
            border: `1px solid ${softBackground(color, 0.35)}` })
  };

  const resolved = iconSpec ? resolveIcon(iconSpec) : { Component: null, source: 'none' as const };
  const Icon = resolved.Component;
  // The icon follows the text colour, so that badge and icon match
  const iconColor = textOnBackground;

  if (!text) {
    return (
      <span style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>
        {editMode ? t('widget.badge.editHint', { defaultValue: 'Badge: maintain the value/mapping' }) : ''}
      </span>
    );
  }

  return (
    <span style={chipStyle} title={props.tooltip ? resolveAll(resolveI18n(props.tooltip, t), dataRow) : text}>
      {Icon && (resolved.source === 'lucide'
        ? <Icon size={iconSize} color={iconColor} style={{ flexShrink: 0 }} />
        : <Icon size={iconSize} style={{ color: iconColor, flexShrink: 0 }} />)}
      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{text}</span>
    </span>
  );
};
