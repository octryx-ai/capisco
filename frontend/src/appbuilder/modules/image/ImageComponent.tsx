import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageOff } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';

/**
 * Image widget: the URL and the alternative text may contain placeholders
 * (${field} from the record, ${param.x}, {{variables.x}}).
 *
 * Data context for the placeholders:
 *  Path 1: properties.queryName -> named page query, first row
 *  Path 2: component.dataset + properties.query -> first row, reloading on
 *         row-selected / appbuilder-filters-changed / appbuilder-data-changed
 *  without either: the currently selected row (properties.listenTo)
 *
 * On a load error properties.fallbackUrl is shown, or a placeholder with
 * properties.fallbackText.
 */

const SAMPLE_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140">' +
      '<rect width="240" height="140" fill="#e8e9ec"/>' +
      '<text x="120" y="75" font-family="sans-serif" font-size="14" fill="#656c7a" text-anchor="middle">Image preview</text>' +
      '</svg>'
  );

export const ImageComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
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
    const onChanged = () => read();
    document.addEventListener('row-selected', onRowSelected as EventListener);
    document.addEventListener('appbuilder-filters-changed', onChanged);
    document.addEventListener('appbuilder-data-changed', onChanged);
    return () => {
      document.removeEventListener('row-selected', onRowSelected as EventListener);
      document.removeEventListener('appbuilder-filters-changed', onChanged);
      document.removeEventListener('appbuilder-data-changed', onChanged);
    };
  }, [props.listenTo]);

  // Path 2: the tile's own dataset query (first row)
  const [ownRow, setOwnRow] = useState<any>(null);
  const lastQueryRef = useRef<string | null>(null);

  const loadOwn = useCallback(
    async (force?: boolean) => {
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
    if (useNamed) return pageQuery.row;
    if (datasetId && ownQuery) return ownRow;
    return selectedRow;
  }, [useNamed, pageQuery.row, datasetId, ownQuery, ownRow, selectedRow]);

  const urlTemplate: string = props.url || component.content || '';
  const resolvedUrl = resolveAll(urlTemplate, dataRow).trim();
  const altText = resolveAll(resolveI18n(props.alt, t), dataRow);
  const fit = (props.fit || 'contain') as React.CSSProperties['objectFit'];
  const radius = props.radius || '4px';
  const fallbackUrl: string = resolveAll(props.fallbackUrl || '', dataRow).trim();
  const fallbackText = resolveI18n(props.fallbackText, t) || t('widget.image.unavailable', { defaultValue: 'Image not available' });

  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    setFallbackFailed(false);
  }, [resolvedUrl]);

  const effectiveUrl = (() => {
    if (!resolvedUrl) return editMode ? SAMPLE_URL : '';
    if (failed && fallbackUrl && !fallbackFailed) return fallbackUrl;
    return resolvedUrl;
  })();

  const showPlaceholder = !effectiveUrl || (failed && (!fallbackUrl || fallbackFailed));

  const wrapperStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius,
    backgroundColor: props.backgroundColor || 'transparent'
  };

  // No image for this record (e.g. a CSV artifact selected): show nothing.
  const hideWhenEmpty = props.hideWhenEmpty === true || props.hideWhenEmpty === 'true';
  if (!editMode && hideWhenEmpty && !resolvedUrl) return null;

  if (showPlaceholder) {
    return (
      <div
        style={{ ...wrapperStyle, flexDirection: 'column', gap: '6px', border: '1px dashed var(--apb-border, #e8e9ec)', color: 'var(--apb-muted, #656c7a)' }}
      >
        <ImageOff size={20} />
        <span style={{ fontSize: '12px' }}>{fallbackText}</span>
      </div>
    );
  }

  const isFallback = failed && !!fallbackUrl;

  const image = (
    <div style={wrapperStyle}>
      <img
        src={effectiveUrl}
        alt={altText}
        title={altText || undefined}
        onError={() => (isFallback ? setFallbackFailed(true) : setFailed(true))}
        style={{
          width: '100%',
          height: '100%',
          objectFit: fit,
          borderRadius: radius,
          display: 'block'
        }}
      />
    </div>
  );
  // Optional: the image at its own pixel size, scrollable (charts with small print).
  if (!(props.showOriginal === true || props.showOriginal === 'true') || editMode) return image;
  return (
    <div style={{ width: '100%' }}>
      {image}
      <details style={{ marginTop: '10px', fontSize: '12px' }}>
        <summary style={{ cursor: 'pointer' }}>{t('widget.image.original', { defaultValue: 'View original size' })}</summary>
        <div style={{ overflow: 'auto', maxHeight: '440px', marginTop: '10px', border: '1px solid var(--apb-border, #e8e9ec)' }}>
          <img src={effectiveUrl} alt={altText} style={{ display: 'block', maxWidth: 'none' }} />
        </div>
      </details>
    </div>
  );
};
