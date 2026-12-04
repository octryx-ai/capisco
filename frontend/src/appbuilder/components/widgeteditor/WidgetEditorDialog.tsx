import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogShell } from '../../../components/ui';
import { useAppBuilderStore } from '../../store';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import type { ContainerComponent } from '../../types';
import { currentPageId, explainChart } from '../../chartquery/api';
import { resolveChartValues } from '../../chartquery/chartQueryBindings';
import { getComponentModule } from '../../modules/registry';
import type { BuilderState } from '../chartbuilder/state';
import { buildSpec } from '../chartbuilder/spec';
import { initialBuilderState } from '../chartbuilder/init';
import { widgetProps } from '../chartbuilder/widgetProps';
import { pageFilterOptions } from '../chartbuilder/pageFilters';
import { parsePageFilters } from '../../pagefilters/model';
import { followPage } from '../../pagefilters/follow';
import { SOFT_PROBLEMS, problemText } from '../chartbuilder/texts';
import { RowsGrid } from '../chartbuilder/RowsGrid';
import { SemanticsDialog } from '../chartbuilder/semantics/SemanticsDialog';
import type { SemanticsView } from '../chartbuilder/semantics/SemanticsDialog';
import { tileSource } from './model/source';
import type { Loading } from './model/loading';
import { loadingOf } from './model/loading';
import { plainText, showsText } from './model/summary';
import { reduceForSql } from './model/toSql';
import { useFieldsPreview } from './fields/useFieldsPreview';
import { FieldsTab } from './fields/FieldsTab';
import { SqlTab } from './sql/SqlTab';
import type { SqlDraft } from './sql/SqlTab';
import { runSqlDraft } from './sql/runSql';
import type { SqlRun } from './sql/runSql';
import { OtherSourcePanel, SqlLockedPanel, ToSqlPanel, droppedText } from './sql/ModePanels';
import { TilePreview } from './panes/TilePreview';
import type { PreviewRows } from './panes/TilePreview';
import { SummaryLine } from './panes/SummaryLine';
import { AdvancedSection } from './panes/AdvancedSection';
import { useIsAdmin } from './useIsAdmin';
import { setDataset, setType } from '../chartbuilder/actions';
import { suggestTypes } from './suggest/suggestTypes';
import { widgetEditSummary, widgetEditTable } from './widgetEditSummary';
import { sameJson, widgetEditChanges, type Converted, type Mode, type Tab } from './widgetEditChanges';
import '../chartbuilder/chartBuilder.css';
import './widgetEditor.css';

import { WidgetEditorSidePane } from './WidgetEditorSidePane';
import { WidgetEditorHeader } from './WidgetEditorHeader';
interface Props {
  component: ContainerComponent;
  containerId: string;
  onUpdateComponent: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
  datasets: Array<{ id: string | number; name: string }>;
  onClose: () => void;
  /** a tile that is not on the page yet ("Add tile"): the display follows the fields until someone picks one */
  isNew?: boolean;
}

/**
 * The per-tile widget editor: summary sentence, live tile, its data (by fields, or SQL for admins) and display settings.
 * It adds no query model, and applying an unchanged tile changes nothing.
 */
export const WidgetEditorDialog: React.FC<Props> = ({ component, containerId, onUpdateComponent, datasets, onClose, isNew = false }) => {
  const { t, i18n } = useTranslation();
  const isAdmin = useIsAdmin();
  const containers = useAppBuilderStore(s => s.containers);
  const pageQueries = useAppBuilderStore(s => s.pageQueries);
  const queryStates = useAppBuilderStore(s => s.queryStates);
  const pageCross = useAppBuilderStore(s => s.settings?.crossFilter === 'on');
  const pageSettings = useAppBuilderStore(s => s.settings);
  const pageFilters = useMemo(() => pageFilterOptions(containers, pageSettings), [containers, pageSettings]);

  // what the tile reads as the editor opens
  const [source] = useState(() => tileSource(component, useAppBuilderStore.getState().pageQueries));
  const startDef: PageQueryDef | undefined = source.kind === 'fields' || source.kind === 'sql' || source.kind === 'other' ? source.query : undefined;
  const [startState] = useState<BuilderState>(() => initialBuilderState(component));
  const [state, setState] = useState<BuilderState>(startState);
  const [startLoading] = useState<Loading>(() => loadingOf(startDef));
  const [loading, setLoading] = useState<Loading>(startLoading);
  const [mode, setMode] = useState<Mode>(
    source.kind === 'sql' || source.kind === 'own' ? 'sql' : source.kind === 'other' || source.kind === 'missing' ? 'other' : 'fields'
  );
  const [tab, setTab] = useState<Tab>(mode === 'sql' && isAdmin ? 'sql' : 'fields');
  const startSql: SqlDraft =
    source.kind === 'sql'
      ? { datasetId: String(source.query.datasetId ?? ''), sql: String(source.query.sql || '') }
      : source.kind === 'own'
        ? { datasetId: source.datasetId, sql: source.sql }
        : { datasetId: '', sql: '' };
  const [sqlDraft, setSqlDraft] = useState<SqlDraft>(startSql);
  const [sqlRun, setSqlRun] = useState<SqlRun>({ status: 'idle' });
  const [converted, setConverted] = useState<Converted | null>(null);
  const [toSql, setToSql] = useState<{ busy: boolean; error?: string | null }>({ busy: false });
  const [propsPatch, setPropsPatch] = useState<Record<string, string>>({});
  const [semantics, setSemantics] = useState<SemanticsView | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const runAbort = useRef<AbortController | null>(null);

  // a tile on SQL or another query shows the page's own rows: run its query once if the page has not yet
  useEffect(() => {
    if (startDef && (mode === 'sql' || mode === 'other') && !useAppBuilderStore.getState().queryStates?.[startDef.name]?.lastRun) {
      void useAppBuilderStore.getState().runPageQuery(startDef.name);
    }
    return () => runAbort.current?.abort();
  }, []);

  const preview = useFieldsPreview(state, mode === 'fields');
  // a new tile starts on the dataset the page reads most (or the only one there is) - one choice less
  useEffect(() => {
    if (!isNew || state.datasetId) return;
    const used = Object.values(useAppBuilderStore.getState().pageQueries || {})
      .map(q => String(q.datasetId ?? ''))
      .filter(Boolean);
    const counts = used.reduce<Record<string, number>>((acc, id) => ({ ...acc, [id]: (acc[id] || 0) + 1 }), {});
    const known = (id: string) => datasets.some(d => String(d.id) === id);
    const best =
      Object.keys(counts)
        .filter(known)
        .sort((a, b) => counts[b] - counts[a])[0] || (datasets.length === 1 ? String(datasets[0].id) : '');
    if (best) setState(s => setDataset(s, best));
  }, [isNew, datasets.length]);
  // a new tile: suggestions from the chosen fields; the first one is shown until a display is picked by hand
  const [typePicked, setTypePicked] = useState(false);
  const suggestions = useMemo(() => (isNew ? suggestTypes(state, preview.fields) : []), [isNew, state, preview.fields]);
  // while the display follows the fields, every slot stays open (a key figure has no x - but the next field may be
  // the time that turns it into a line): the slots see a chart, the preview the suggested display
  const autoType = isNew && !typePicked;
  const slotState: BuilderState = autoType ? { ...state, type: 'bar' } : state;
  useEffect(() => {
    if (!isNew || typePicked || !suggestions.length || suggestions.includes(state.type)) return;
    setState(s => setType(s, suggestions[0]));
  }, [isNew, typePicked, suggestions, state.type]);
  const reservedNames = useMemo(
    () =>
      Object.values(pageQueries)
        .filter(q => q.kind !== 'chart')
        .map(q => q.name),
    [pageQueries]
  );
  const nameTaken = reservedNames.includes(state.queryName) || !state.queryName;
  const blockingTexts = [...new Set(preview.blocking.map(p => problemText(t, p.code, p.subject)))];
  const datasetName = (id: string) => datasets.find(d => String(d.id) === String(id))?.name || preview.fields?.name || (id ? `#${id}` : '');
  const typeLabel = (type: string) => t(`palette.type.${type}`, { defaultValue: getComponentModule(type)?.label || type });

  // A new tile follows the page's time range & filters once its dataset is known (pagefilters/follow.ts); a tile that
  // already has a chart description keeps what it has until someone picks another dataset.
  const followed = useRef<string | null>(startDef?.kind === 'chart' ? String(startDef.datasetId ?? '') : null);
  useEffect(() => {
    const fields = preview.fields;
    if (mode !== 'fields' || !fields || String(fields.datasetId) !== state.datasetId || followed.current === state.datasetId) return;
    followed.current = state.datasetId;
    setState(s => followPage(s, fields, parsePageFilters(useAppBuilderStore.getState().settings)));
  }, [preview.fields, mode]);

  // ---------------------------------------------------------------- fields mode: the tile as it will be
  const fieldsPatch = useMemo(
    () => widgetProps(state, preview.built, preview.fields, component.properties),
    [state, preview.built, preview.fields, component.properties]
  );
  const fieldsComponent = useMemo<ContainerComponent>(
    () =>
      ({
        ...component,
        type: fieldsPatch.type,
        content: state.title ?? component.content,
        properties: { ...(component.properties || {}), ...fieldsPatch.properties }
      }) as ContainerComponent,
    [component, fieldsPatch, state.title]
  );
  const fieldsRows: PreviewRows | null = preview.run.result
    ? {
        rows: preview.run.result.rows,
        columns: preview.run.result.columns,
        loading: preview.run.status === 'loading',
        truncated: preview.run.result.truncated,
        range: preview.run.result.range ?? null,
        executionTimeMs: preview.run.result.executionTimeMs,
        error: preview.run.status === 'error' ? preview.run.error : null
      }
    : { rows: [], loading: preview.run.status !== 'error', error: preview.run.status === 'error' ? preview.run.error : null };

  // ---------------------------------------------------------------- sql / other mode
  const queryName = mode === 'fields' ? state.queryName : converted?.name || (startDef?.name ?? String(component.properties?.queryName || ''));
  const sqlWidget = converted?.type || component.type;
  const sqlProps = useMemo(
    () => ({ ...(component.properties || {}), ...(converted?.props || {}), ...propsPatch }),
    [component.properties, converted, propsPatch]
  );
  const sqlComponent = useMemo<ContainerComponent>(
    () => ({ ...component, type: sqlWidget, content: state.title ?? component.content, properties: sqlProps }) as ContainerComponent,
    [component, sqlWidget, sqlProps, state.title]
  );
  const live = queryName ? queryStates?.[queryName] : undefined;
  const sqlRows: PreviewRows | null =
    sqlRun.status === 'done'
      ? { rows: sqlRun.rows || [], executionTimeMs: sqlRun.ms }
      : sqlRun.status === 'loading'
        ? { rows: [], loading: true }
        : sqlRun.status === 'error'
          ? { rows: [], error: sqlRun.error }
          : null;
  const sqlColumns = sqlRun.status === 'done' ? sqlRun.columns || [] : Array.isArray(live?.data) && live!.data[0] ? Object.keys(live!.data[0]) : [];

  const test = (draft: SqlDraft = sqlDraft) => {
    if (!draft.datasetId || !draft.sql.trim()) return;
    runAbort.current?.abort();
    const abort = new AbortController();
    runAbort.current = abort;
    setSqlRun({ status: 'loading' });
    runSqlDraft({ ...draft, limit: loading.limit, timeoutMs: loading.timeoutMs }, abort.signal)
      .then(r => {
        if (!abort.signal.aborted) setSqlRun(r);
      })
      .catch(e => {
        if (!abort.signal.aborted) setSqlRun({ status: 'error', error: e instanceof Error ? e.message : String(e) });
      });
  };

  // ---------------------------------------------------------------- switching
  const reduced = useMemo(() => reduceForSql(state, pageCross), [state, pageCross]);
  const convert = () => {
    const built = buildSpec(reduced.state, preview.fields);
    if (built.problems.some(p => !SOFT_PROBLEMS.includes(p.code))) return;
    setToSql({ busy: true });
    explainChart({
      datasetId: Number(state.datasetId),
      chart: { ...built.spec, crossFilter: false },
      values: resolveChartValues(built.params, (window as any).capiscoSelectedRow),
      pageId: currentPageId()
    })
      .then(explain => {
        if (!explain.pageSql) {
          setToSql({ busy: false, error: t('widgetEditor.toSql.none', { defaultValue: 'The server wrote no single statement for this tile.' }) });
          return;
        }
        const patch = widgetProps(reduced.state, built, preview.fields, component.properties);
        const draft = { datasetId: state.datasetId, sql: explain.pageSql };
        setConverted({ dropped: reduced.dropped, fixed: reduced.fixed, props: patch.properties, type: patch.type, name: state.queryName });
        setSqlDraft(draft);
        // the chart's refresh comes along onto the SQL query
        setLoading({ ...loading, refreshFrom: state.interaction.refreshFrom, refreshIntervalMs: state.interaction.refreshIntervalMs });
        setMode('sql');
        setTab('sql');
        setToSql({ busy: false });
        test(draft);
      })
      .catch(e => setToSql({ busy: false, error: e instanceof Error ? e.message : String(e) }));
  };
  const backToFields = () => {
    setConverted(null);
    setSqlDraft(startSql);
    setSqlRun({ status: 'idle' });
    setLoading(startLoading);
    setMode('fields');
    setTab('fields');
  };
  /** A tile on SQL (or another source) built anew from fields: a chart query of its own; the old query stays. */
  const rebuild = () => {
    const fresh = initialBuilderState({ ...component, properties: { ...(component.properties || {}), queryName: '' } } as ContainerComponent);
    setState({ ...fresh, datasetId: sqlDraft.datasetId || fresh.datasetId, title: state.title });
    setConverted(null);
    setLoading({});
    setMode('fields');
    setTab('fields');
  };

  // ---------------------------------------------------------------- apply
  // the title is the widget's; only a changed description rewrites the chart query
  const fieldsDirty = !sameJson({ ...state, title: '' }, { ...startState, title: '' });
  const apply = () => {
    setApplyError(null);
    try {
      const store = useAppBuilderStore.getState();
      const { list, nextQueries, props, type, dataset, run } = widgetEditChanges({
        queries: store.pageQueries,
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
        language: i18n?.language,
        propsPatch,
        isAdmin,
        sqlDraft,
        startSql,
        converted,
        queryName
      });
      if (!sameJson(nextQueries, list)) store.setPageQueries(nextQueries);
      const update: Partial<ContainerComponent> = {};
      if (!sameJson(props, component.properties || {})) update.properties = props;
      if (type !== component.type) update.type = type;
      if (dataset !== undefined) (update as any).dataset = dataset;
      if ((state.title ?? '') !== (component.content ?? '')) update.content = state.title;
      // a new tile without a title is named by what it shows ("Cancellations per day"), as its query is described
      const named = isNew && mode === 'fields' && !state.title?.trim() ? plainText(showsText(t, state, preview.fields, i18n?.language)) : '';
      if (named) update.content = named;
      if (Object.keys(update).length) onUpdateComponent(component.id, containerId, update);
      // the tile shows its new data right away (the editor runs page queries on demand only)
      if (run && useAppBuilderStore.getState().pageQueries[run]) void useAppBuilderStore.getState().runPageQuery(run, { force: true });
      onClose();
    } catch (e) {
      setApplyError(e instanceof Error ? e.message : String(e));
    }
  };

  const summary = widgetEditSummary({
    t,
    language: i18n?.language,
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
  });

  const applyDisabled =
    mode === 'fields'
      ? preview.blocking.length > 0 || nameTaken || !preview.fields
      : mode === 'sql' && isAdmin
        ? !sqlDraft.datasetId || !sqlDraft.sql.trim()
        : false;
  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'fields', label: t('widgetEditor.tab.fields', { defaultValue: 'By fields' }) },
    ...(isAdmin ? [{ id: 'sql' as Tab, label: 'SQL' }] : []),
    { id: 'table', label: t('widgetEditor.tab.table', { defaultValue: 'Table' }) }
  ];
  const { tableRows, tableColumns } = widgetEditTable(mode, preview, sqlRun, live);
  const otherWhat = source.kind === 'other' ? source.what : 'missing';

  return (
    <DialogShell open onClose={onClose} width="min(1240px, 96vw)" labelledBy="apb-we-title">
      <div className="apb-cb apb-we">
        <WidgetEditorHeader
          t={t}
          component={component}
          isNew={isNew}
          mode={mode}
          tab={tab}
          state={state}
          queryName={queryName}
          sqlWidget={sqlWidget}
          fieldsPatch={fieldsPatch}
          blockingTexts={blockingTexts}
          typeLabel={typeLabel}
          applyDisabled={applyDisabled}
          apply={apply}
          onClose={onClose}
        />
        <SummaryLine parts={summary} />

        <div className="apb-we__body">
          <div className="apb-we__main">
            <section className="apb-we__preview" aria-label={t('widgetEditor.preview', { defaultValue: 'Preview' })}>
              {mode === 'fields' ? (
                <TilePreview
                  component={fieldsComponent}
                  rows={fieldsRows}
                  blocking={preview.fields ? blockingTexts : []}
                  idle={
                    !state.datasetId
                      ? t('widgetEditor.previewIdle', { defaultValue: 'Choose a dataset and what to measure - the tile appears here.' })
                      : undefined
                  }
                />
              ) : (
                <TilePreview component={sqlComponent} rows={sqlRows} blocking={[]} />
              )}
              {applyError && (
                <p className="apb-cb-error" role="alert">
                  {applyError}
                </p>
              )}
            </section>

            <section className="apb-we__data" aria-label={t('widgetEditor.data', { defaultValue: 'Data' })}>
              <div className="apb-cb-tabs" role="tablist" aria-label={t('widgetEditor.data', { defaultValue: 'Data' })}>
                {tabs.map(x => (
                  <button
                    key={x.id}
                    type="button"
                    role="tab"
                    id={`apb-we-tab-${x.id}`}
                    aria-selected={tab === x.id}
                    aria-controls="apb-we-tabpanel"
                    onClick={() => setTab(x.id)}
                  >
                    {x.label}
                  </button>
                ))}
              </div>
              <div role="tabpanel" id="apb-we-tabpanel" aria-labelledby={`apb-we-tab-${tab}`} className="apb-we__tabpanel">
                {tab === 'fields' && mode === 'fields' && (
                  <FieldsTab
                    state={slotState}
                    setState={next => setState(autoType ? { ...next, type: state.type } : next)}
                    fields={preview.fields}
                    fieldsLoading={preview.fieldsLoading}
                    fieldsError={preview.fieldsError}
                    datasets={datasets}
                    pageFilters={pageFilters}
                    onSemantics={isAdmin ? setSemantics : undefined}
                  />
                )}
                {tab === 'fields' && mode === 'sql' && <SqlLockedPanel converting={!!converted} onBack={backToFields} onRebuild={rebuild} canEdit={isAdmin} />}
                {tab === 'fields' && mode === 'other' && (
                  <OtherSourcePanel what={otherWhat} name={String(component.properties?.queryName || '')} onRebuild={rebuild} />
                )}
                {tab === 'sql' && isAdmin && mode === 'fields' && (
                  <ToSqlPanel
                    dropped={reduced.dropped}
                    fixed={reduced.fixed.map(f => pageFilters.find(p => p.name === f)?.label || f)}
                    ready={preview.ready}
                    busy={toSql.busy}
                    error={toSql.error}
                    onConvert={convert}
                  />
                )}
                {tab === 'sql' && isAdmin && mode === 'sql' && (
                  <SqlTab
                    draft={sqlDraft}
                    setDraft={setSqlDraft}
                    datasets={datasets}
                    pageFilters={pageFilters}
                    run={sqlRun}
                    onTest={() => test()}
                    converted={converted ? { dropped: converted.dropped.map(d => droppedText(t, d)), fixed: converted.fixed } : null}
                  />
                )}
                {tab === 'sql' && isAdmin && mode === 'other' && (
                  <p className="apb-cb-muted">{t('widgetEditor.other.where', { defaultValue: 'It is set up in the page settings under "Page queries".' })}</p>
                )}
                {tab === 'table' &&
                  (tableRows.length ? (
                    <RowsGrid rows={tableRows} columns={tableColumns} height={260} label={t('widgetEditor.tab.table', { defaultValue: 'Table' })} />
                  ) : (
                    <p className="apb-cb-muted">{t('widgetEditor.tableEmpty', { defaultValue: 'No rows yet.' })}</p>
                  ))}
              </div>
              <AdvancedSection
                mode={mode}
                loading={loading}
                setLoading={setLoading}
                rowLimit={state.rowLimit}
                setRowLimit={n => setState({ ...state, rowLimit: n })}
                refresh={
                  mode === 'fields'
                    ? { from: state.interaction.refreshFrom, intervalMs: state.interaction.refreshIntervalMs }
                    : { from: loading.refreshFrom, intervalMs: loading.refreshIntervalMs }
                }
                setRefresh={r =>
                  mode === 'fields'
                    ? setState({ ...state, interaction: { ...state.interaction, refreshFrom: r.from, refreshIntervalMs: r.intervalMs } })
                    : setLoading({ ...loading, refreshFrom: r.from, refreshIntervalMs: r.intervalMs })
                }
                pageFilters={pageFilters}
                queryName={queryName}
                setQueryName={mode === 'fields' && source.kind !== 'fields' ? name => setState({ ...state, queryName: name }) : null}
                nameTaken={mode === 'fields' && nameTaken}
              />
            </section>
          </div>

          <WidgetEditorSidePane
            t={t}
            component={component}
            isNew={isNew}
            mode={mode}
            preview={preview}
            state={state}
            setState={setState}
            setTypePicked={setTypePicked}
            propsPatch={propsPatch}
            setPropsPatch={setPropsPatch}
            sqlColumns={sqlColumns}
            sqlProps={sqlProps}
            sqlWidget={sqlWidget}
            suggestions={suggestions}
          />
        </div>
      </div>
      {isAdmin && semantics && state.datasetId && (
        <SemanticsDialog datasetId={state.datasetId} view={semantics} onClose={() => setSemantics(null)} onChanged={preview.reloadFields} />
      )}
    </DialogShell>
  );
};

export default WidgetEditorDialog;
