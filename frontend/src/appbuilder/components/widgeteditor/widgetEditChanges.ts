import type { TFunc } from '../../../utils/translateFunction';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import type { ContainerComponent } from '../../types';
import type { BuilderState } from '../chartbuilder/state';
import { applyBuilder } from '../chartbuilder/apply';
import { tileSource } from './model/source';
import type { Loading } from './model/loading';
import { loadingOf, mergeLoading } from './model/loading';
import { plainText, showsText } from './model/summary';
import type { DroppedPart } from './model/toSql';
import { sqlQueryFrom } from './model/toSql';
import type { useFieldsPreview } from './fields/useFieldsPreview';
import type { SqlDraft } from './sql/SqlTab';

/** A tile switched to SQL in this session (not applied yet): what came along, the widget it becomes. */
/** The way the editor edits the tile's data, and its tabs. */
export type Mode = 'fields' | 'sql' | 'other';
export type Tab = 'fields' | 'sql' | 'table';

export interface Converted {
  dropped: DroppedPart[];
  fixed: string[];
  props: Record<string, string>;
  type: string;
  name: string;
}

/** Loading keys a chart query keeps on its definition; its refresh lives in the description's state. */
export const chartLoading = (l: Loading): Loading => ({ runOnLoad: l.runOnLoad, loadOnFirstUse: l.loadOnFirstUse, timeoutMs: l.timeoutMs });

export const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

interface WidgetEditInput {
  queries: Record<string, PageQueryDef>;
  mode: Mode;
  fieldsDirty: boolean;
  source: ReturnType<typeof tileSource>;
  state: BuilderState;
  startState: BuilderState;
  preview: ReturnType<typeof useFieldsPreview>;
  component: ContainerComponent;
  startDef: PageQueryDef | undefined;
  startLoading: Loading;
  loading: Loading;
  t: TFunc;
  language: string | undefined;
  propsPatch: Record<string, string>;
  isAdmin: boolean;
  sqlDraft: SqlDraft;
  startSql: SqlDraft;
  converted: Converted | null;
  queryName: string;
}

/** What applying the widget editor changes: the page queries, the widget's properties, type and dataset, and the query to run. */
export function widgetEditChanges({
  queries,
  mode,
  fieldsDirty,
  source,
  state,
  startState,
  preview,
  component,
  startDef,
  startLoading,
  loading,
  t,
  language,
  propsPatch,
  isAdmin,
  sqlDraft,
  startSql,
  converted,
  queryName
}: WidgetEditInput) {
  const list = Object.values(queries);
  let nextQueries: PageQueryDef[] = list;
  let props: Record<string, any> = component.properties || {};
  let type = component.type;
  let dataset: string | undefined;
  let run: string | null = null;

  if (mode === 'fields') {
    if (fieldsDirty || source.kind !== 'fields') {
      const applied = applyBuilder(state, preview.built, component, queries, preview.fields);
      nextQueries = applied.queries;
      props = (applied.update.properties || props) as Record<string, any>;
      type = (applied.update as any).type || type;
      run = state.queryName;
    }
    const start = startDef?.kind === 'chart' && startDef.name === state.queryName ? chartLoading(startLoading) : {};
    nextQueries = nextQueries.map(q => (q.name === state.queryName ? mergeLoading(q, start, chartLoading(loading)) : q));
    // the overview's words for the query: what the tile shows - unless someone wrote their own
    if (run) {
      const sentence = plainText(showsText(t, state, preview.fields, language));
      const before = queries[state.queryName]?.description;
      const written = plainText(showsText(t, startState, preview.fields, language));
      if (sentence && (!before || before === written)) nextQueries = nextQueries.map(q => (q.name === state.queryName ? { ...q, description: sentence } : q));
    }
  } else if (mode === 'sql' && source.kind === 'own' && !converted) {
    // the widget's own SQL - written on the widget, as its properties panel does
    props = { ...props, ...propsPatch };
    if (isAdmin && sqlDraft.sql !== startSql.sql) props = { ...props, query: sqlDraft.sql };
    if (isAdmin && sqlDraft.datasetId !== startSql.datasetId) dataset = sqlDraft.datasetId;
  } else if (mode === 'sql') {
    const name = queryName;
    const previous = queries[name];
    let def: PageQueryDef;
    if (converted) {
      def = sqlQueryFrom(previous, name, sqlDraft.datasetId, sqlDraft.sql);
      def = mergeLoading(def, loadingOf(previous), loading);
    } else {
      def = { ...previous };
      // administrators edit the SQL; nobody else ever changes it (they do not see it)
      if (isAdmin && sqlDraft.sql !== startSql.sql) def.sql = sqlDraft.sql;
      if (isAdmin && sqlDraft.datasetId !== startSql.datasetId) def.datasetId = sqlDraft.datasetId;
      def = mergeLoading(def, startLoading, loading);
    }
    nextQueries = previous ? list.map(q => (q.name === name ? def : q)) : [...list, def];
    props = { ...props, ...(converted?.props || {}), ...propsPatch, queryName: name };
    type = converted?.type || type;
    run = sameJson(def, previous) ? null : name;
  } else {
    if (source.kind === 'other') nextQueries = list.map(q => (q.name === source.query.name ? mergeLoading(q, startLoading, loading) : q));
    props = { ...props, ...propsPatch };
  }
  return { list, nextQueries, props, type, dataset, run };
}
