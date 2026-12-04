import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePageQuery } from './usePageData';
import { ContainerComponent } from '../types';
import { resolveI18n } from '../utils/textResolve';
/** Local display consumer only: no queries, record grants or assistant uploads. */
export function useRecordSource(component: ContainerComponent, editMode: boolean, sample: Record<string, unknown>) {
  const { t } = useTranslation();
  const queryName = String(component.properties?.queryName || '');
  const query = usePageQuery(queryName);
  const requiredName = String(component.properties?.requiredQuery || '');
  const required = usePageQuery(requiredName);
  const source = String(component.properties?.listenTo || 'capiscoSelectedRow');
  const rawPreview = component.properties?.editorPreview;
  const preview = editMode && ['sample', 'long', 'missing'].includes(rawPreview) ? rawPreview : '';
  const previewRow = useMemo(() => {
    const values: Record<string, unknown> = { ...sample };
    if (preview) {
      for (const key of ['fields', 'roles', 'milestones', 'signals']) {
        try {
          const config = component.properties?.[key];
          const entries = typeof config === 'string' ? JSON.parse(config) : config;
          if (Array.isArray(entries))
            entries.forEach((entry, i) => {
              if (!entry?.field) return;
              const value =
                key === 'roles'
                  ? [756, 276, 250, 528][i % 4]
                  : key === 'milestones' || entry.type === 'timestamp'
                    ? new Date(Date.UTC(2026, 9, 8 + i, 7, 14)).toISOString()
                    : entry.type === 'number'
                      ? 120
                      : preview === 'long'
                        ? 'Synthetic long value for layout preview — '.repeat(4)
                        : `Synthetic ${resolveI18n(entry.label || entry.field, t)}`;
              values[entry.field] = preview === 'missing' ? null : value;
              if (entry.secondaryField) values[entry.secondaryField] = preview === 'missing' ? null : 'Synthetic secondary value';
            });
        } catch {
          /* Invalid configuration stays visible in the widget. */
        }
      }
    }
    return values;
  }, [component.properties, preview, sample, t]);
  const [selection, setSelection] = useState<{
    source: string;
    row: Record<string, unknown> | null;
  }>({ source: '', row: null });
  useEffect(() => {
    if (queryName) return;
    const read = () => {
      const bag = (window as any).appBuilderRecordSelections;
      const data = source !== 'capiscoSelectedRow' && bag && Object.prototype.hasOwnProperty.call(bag, source) ? bag[source] : (window as any)[source] || null;
      setSelection(previous => (previous.source === source && previous.row === data ? previous : { source, row: data }));
    };
    read();
    document.addEventListener('row-selected', read);
    document.addEventListener('appbuilder-filters-changed', read);
    document.addEventListener('appbuilder-data-changed', read);
    document.addEventListener('appbuilder-record-selected', read);
    const timer = setInterval(read, 250);
    return () => {
      clearInterval(timer);
      document.removeEventListener('row-selected', read);
      document.removeEventListener('appbuilder-filters-changed', read);
      document.removeEventListener('appbuilder-data-changed', read);
      document.removeEventListener('appbuilder-record-selected', read);
    };
  }, [queryName, source]);
  const ambiguous = component.properties?.requireUnique === true && query.exists && !query.loading && (query.data.length > 1 || query.truncated);
  const error = ambiguous
    ? t('recordSource.ambiguousRecord')
    : queryName && !query.exists
      ? t('workbench.bindingMissing', { defaultValue: 'The configured page query is unavailable.' })
      : query.error;
  const row = queryName ? (query.loading || error ? null : query.row) : selection.source === source ? selection.row : null;
  const allowed = !requiredName || (required.exists && !required.loading && !required.error && !!required.row);
  if (preview)
    return {
      row: previewRow,
      loading: false,
      error: null,
      sample: true,
      emptyText: t('workbench.previewMissing', { defaultValue: 'Synthetic missing values' })
    };
  return {
    row: allowed ? row || (editMode && !queryName ? sample : null) : null,
    loading: (!!queryName && query.loading) || (!!requiredName && required.loading),
    error: error || required.error,
    sample: !row && !!editMode && !queryName,
    emptyText: component.properties?.emptyText
      ? resolveI18n(component.properties.emptyText, t)
      : t(queryName ? 'workbench.recordEmpty' : 'detailRow.selectRow', { defaultValue: queryName ? 'No data for the selected filters' : 'Please select a row' })
  };
}
