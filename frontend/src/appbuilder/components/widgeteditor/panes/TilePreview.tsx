import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getComponentModule } from '../../../modules/registry';
import { PageQueryOverrideContext } from '../../../hooks/usePageData';
import type { QueryState } from '../../../store/slices/globalStateSlice';
import type { ContainerComponent } from '../../../types';
import type { ChartColumn } from '../../../chartquery/types';
import { WidgetBoundary } from '../../canvas/WidgetBoundary';

export const PREVIEW_QUERY = '__widgetEditorPreview';

/** Rows the preview shows instead of the page's (a draft that is not saved yet). */
export interface PreviewRows {
  rows: Array<Record<string, unknown>>;
  columns?: ChartColumn[];
  loading?: boolean;
  error?: string | null;
  truncated?: boolean;
  range?: { from: string; to: string; timeZone?: string | null } | null;
  executionTimeMs?: number;
}

/**
 * The real tile, live: the widget module renders with the editor's properties. With `rows` the tile reads the
 * draft's answer (the page query is replaced for this tile only - nothing is registered, nothing can leak into the
 * saved layout); without, it reads the page's own query as the page does.
 */
export const TilePreview: React.FC<{ component: ContainerComponent; rows: PreviewRows | null; blocking: string[]; idle?: string }> = ({
  component,
  rows,
  blocking,
  idle
}) => {
  const { t } = useTranslation();
  const module = getComponentModule(component.type);
  const override = useMemo<Record<string, QueryState> | null>(
    () =>
      rows
        ? {
            [PREVIEW_QUERY]: {
              data: rows.rows,
              isLoading: !!rows.loading,
              error: rows.error || null,
              lastRun: rows.loading ? null : new Date().toISOString(),
              truncated: rows.truncated === true,
              rowCount: rows.rows.length,
              chart: rows.columns ? { columns: rows.columns, range: rows.range ?? null, executionTimeMs: rows.executionTimeMs ?? 0 } : undefined
            } as QueryState
          }
        : null,
    [rows]
  );
  const shown = useMemo(
    () => (rows ? ({ ...component, properties: { ...(component.properties || {}), queryName: PREVIEW_QUERY } } as ContainerComponent) : component),
    [component, rows]
  );

  if (blocking.length) {
    return (
      <ul className="apb-cb-problems" aria-label={t('chartBuilder.preview.missing', { defaultValue: 'Still missing' })}>
        {blocking.map(p => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    );
  }
  if (idle) return <p className="apb-we-idle">{idle}</p>;
  const body = module ? module.render({ component: shown, editMode: false }) : null;
  return (
    <div className="apb-we-stage" aria-busy={!!rows?.loading}>
      {rows?.error && (
        <p className="apb-cb-error" role="alert">
          {rows.error}
        </p>
      )}
      <WidgetBoundary key={component.type} tileType={component.type}>
        {override ? <PageQueryOverrideContext.Provider value={override}>{body}</PageQueryOverrideContext.Provider> : body}
      </WidgetBoundary>
    </div>
  );
};
