import type { TFunc } from '../../../utils/translateFunction';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import { templateOf } from '../../store/slices/pageQuerySlice';
import type { BuilderState } from '../chartbuilder/state';
import { filterNamesOf } from './model/source';
import type { Loading } from './model/loading';
import { fieldsSummary, sqlSummary } from './model/summary';
import type { SummaryContext } from './model/summary';
import type { SqlDraft } from './sql/SqlTab';
import type { SqlRun } from './sql/runSql';
import type { useFieldsPreview } from './fields/useFieldsPreview';
import type { Mode } from './widgetEditChanges';

interface WidgetEditSummaryInput {
  t: TFunc;
  language: string | undefined;
  mode: Mode;
  preview: ReturnType<typeof useFieldsPreview>;
  sqlRun: SqlRun;
  live: { isLoading?: boolean; error?: unknown; data?: unknown; lastRun?: unknown; durationMs?: number } | undefined;
  pageFilters: SummaryContext['pageFilters'];
  loading: Loading;
  state: BuilderState;
  sqlDraft: SqlDraft;
  datasetName: (id: string) => string | undefined;
  sqlColumns: string[];
  startDef: PageQueryDef | undefined;
}

/** The summary line of the widget editor: what the tile shows, its data source and the state of the last run. */
export function widgetEditSummary({
  t,
  language,
  mode,
  preview,
  sqlRun,
  live,
  pageFilters,
  loading,
  state,
  sqlDraft,
  datasetName,
  sqlColumns,
  startDef
}: WidgetEditSummaryInput) {
  const status = (): SummaryContext['status'] => {
    if (mode === 'fields') {
      if (preview.run.status === 'loading') return { loading: true };
      if (preview.run.status === 'error') return { error: preview.run.error };
      return preview.run.result ? { rows: preview.run.result.rowCount, ms: preview.run.result.executionTimeMs } : undefined;
    }
    if (sqlRun.status === 'loading') return { loading: true };
    if (sqlRun.status === 'error') return { error: sqlRun.error };
    if (sqlRun.status === 'done') return { rows: sqlRun.rows?.length ?? 0, ms: sqlRun.ms };
    if (live?.isLoading) return { loading: true };
    if (live?.error) return { error: String(live.error) };
    return Array.isArray(live?.data) && live?.lastRun ? { rows: live!.data.length, ms: live!.durationMs } : undefined;
  };
  const ctx: SummaryContext = {
    lang: language,
    pageFilters,
    loading,
    status: status(),
    datasetName: mode === 'fields' ? datasetName(state.datasetId) : sqlDraft.datasetId ? datasetName(sqlDraft.datasetId) : undefined
  };
  const summary =
    mode === 'fields'
      ? fieldsSummary(t, state, preview.fields, {
          ...ctx,
          loading: { ...loading, refreshFrom: state.interaction.refreshFrom, refreshIntervalMs: state.interaction.refreshIntervalMs }
        })
      : sqlSummary(
          t,
          {
            columns: sqlColumns,
            filters: filterNamesOf(mode === 'sql' ? sqlDraft.sql : startDef ? templateOf(startDef) : ''),
            description: startDef?.description
          },
          ctx
        );
  return summary;
}

/** The rows and columns of the editor's table tab: the fields preview, the last SQL run or the page's own rows. */
export function widgetEditTable(mode: Mode, preview: ReturnType<typeof useFieldsPreview>, sqlRun: SqlRun, live: WidgetEditSummaryInput['live']) {
  const tableRows =
    mode === 'fields' ? preview.run.result?.rows || [] : sqlRun.status === 'done' ? sqlRun.rows || [] : Array.isArray(live?.data) ? live!.data : [];
  const tableColumns = mode === 'fields' ? (preview.run.result?.columns || []).map(c => ({ name: c.name, label: c.label || c.name })) : undefined;
  return { tableRows, tableColumns };
}
