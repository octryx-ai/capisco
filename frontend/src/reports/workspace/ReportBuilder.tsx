import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Redo2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import '../../appbuilder/modules';
import { useAppBuilderStore } from '../../appbuilder/store';
import { usePageDataBridge } from '../../appbuilder/hooks/usePageData';
import { PageIdentityContext } from '../../appbuilder/hooks/PageIdentityContext';
import { useAuth } from '../../context/AuthContext';
import { ReportDocument, type Selection } from '../print/ReportDocument';
import { findBlock, type BlockRef } from '../blocks/bodyOps';
import { listVisibleTenants, type ReportCheck, type VisibleTenant } from '../api/reportsApi';
import { mmToPx, paperBox } from '../model/paper';
import { useReportWorkspace } from './useReportWorkspace';
import { useReportBodyEditing } from './useReportBodyEditing';
import { Palette, DRAG_BAND, DRAG_BODY } from './Palette';
import { PagePanel } from './PagePanel';
import { BandPanel } from './BandPanel';
import { BlockPanel } from './BlockPanel';
import { DataPanel } from './DataPanel';
import { CheckDialog, ParamsDialog, PdfDialog } from './dialogs';
import './workspace.css';

type Tab = 'page' | 'block' | 'data';
const ZOOMS = [0.5, 0.65, 0.8, 1, 1.25];

const PAPER_PRESETS: { key: string; size: 'A4' | 'A3' | 'Letter'; orientation: 'portrait' | 'landscape' }[] = [
  { key: 'a4p', size: 'A4', orientation: 'portrait' },
  { key: 'a4l', size: 'A4', orientation: 'landscape' },
  { key: 'a3p', size: 'A3', orientation: 'portrait' }
];

/**
 * The Report Builder: blocks left, paper pages in the middle with margins, header, footer
 * and page-break guides, properties right (Page / Block / Data). Edit vs page view; test parameters,
 * PDF preview, check report, publish.
 */
export const ReportBuilder: React.FC = () => {
  const { pageId = '' } = useParams<{ pageId: string }>();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const auth = useAuth() as any;
  const isAdmin = Array.isArray(auth?.user?.roles) && auth.user.roles.some((r: string) => r === 'ADMIN' || r === 'ROLE_ADMIN');
  const ws = useReportWorkspace(pageId);
  const { report, containers, selection, setSelection } = ws;
  const datasets = useAppBuilderStore(s => s.datasets);
  const dataSources = useAppBuilderStore(s => s.dataSources);
  const [mode, setMode] = useState<'edit' | 'page'>('edit');
  const [tab, setTab] = useState<Tab>('page');
  // 'fit': the sheet fills the canvas width (also after switching to landscape); a number once the user zooms
  const [zoomChoice, setZoomChoice] = useState<'fit' | number>('fit');
  const canvasRef = useRef<HTMLElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => setCanvasWidth(el.clientWidth));
    observer.observe(el);
    setCanvasWidth(el.clientWidth);
    return () => observer.disconnect();
  }, [ws.loading, ws.canEdit]);
  const [dialog, setDialog] = useState<'params' | 'pdf' | 'check' | null>(null);
  const [check, setCheck] = useState<ReportCheck | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const [tenants, setTenants] = useState<VisibleTenant[]>([]);
  useEffect(() => {
    listVisibleTenants()
      .then(list => setTenants(Array.isArray(list) ? list : []))
      .catch(() => setTenants([]));
  }, []);
  const language = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];

  useEffect(() => {
    const state = useAppBuilderStore.getState();
    void state.loadDatasets();
    void state.loadDataSources();
  }, []);
  // selection, filters and data events mirrored; queries run on load and on demand (as in the App Builder editor)
  usePageDataBridge(undefined, true, false);

  const { addBlock, addBandBlock, updateComponent, updateContainer, move, duplicate, remove } = useReportBodyEditing({
    ws,
    selection,
    setSelection,
    setTab,
    mode,
    setMode,
    setNotice,
    t
  });

  // ---- drag & drop from the palette onto the pages
  const onDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(DRAG_BODY) || e.dataTransfer.types.includes(DRAG_BAND)) {
      e.preventDefault();
      setDropping(true);
    }
  };
  const onDrop = (e: React.DragEvent) => {
    setDropping(false);
    const body = e.dataTransfer.getData(DRAG_BODY);
    const band = e.dataTransfer.getData(DRAG_BAND);
    const el = e.target as HTMLElement;
    if (band) {
      e.preventDefault();
      const bandEl = el.closest('[data-band]') as HTMLElement | null;
      const which = (bandEl?.dataset.band as 'header' | 'footer') || (selection?.kind === 'band' ? selection.band : 'header');
      let slot: 'left' | 'center' | 'right' = 'right';
      if (bandEl) {
        const rect = bandEl.getBoundingClientRect();
        const x = (e.clientX - rect.left) / Math.max(1, rect.width);
        slot = x < 1 / 3 ? 'left' : x < 2 / 3 ? 'center' : 'right';
      }
      addBandBlock(band, which, slot);
      return;
    }
    if (body) {
      e.preventDefault();
      const piece = el.closest('[data-block]') as HTMLElement | null;
      const key = piece?.dataset.block;
      let target: BlockRef | null = null;
      if (key) {
        const found = findBlock(containers, key);
        target = found ? { containerId: found.container.id, componentId: key } : containers.some(c => c.id === key) ? { containerId: key } : null;
      }
      addBlock(body, target || (containers.length ? { containerId: containers[containers.length - 1].id } : null));
    }
  };

  const onSelect = useCallback(
    (next: Selection) => {
      setSelection(next);
      if (next) setTab('block');
    },
    [setSelection]
  );

  const running = useMemo(
    () => ({
      title: report.title || ws.pageName,
      language,
      parameters: ws.resolved?.parameters || {},
      definitions: report.parameters,
      brand: ws.brand,
      generatedAt: ws.generatedAt
    }),
    [report.title, report.parameters, ws.pageName, language, ws.resolved, ws.brand, ws.generatedAt]
  );

  const selectedBlock = useMemo(() => {
    if (selection?.kind !== 'block') return null;
    const container = containers.find(c => c.id === selection.containerId);
    if (!container) return null;
    const component = selection.componentId ? container.components.find(c => c.id === selection.componentId) : undefined;
    if (selection.componentId && !component) return null;
    return { container, component };
  }, [selection, containers]);

  const published = !!ws.publishedLabel;

  const doPublish = async () => {
    const ok = await ws.publish();
    setNotice(ok ? t('reports.publish.done', { defaultValue: 'Published - PDFs now show this version.' }) : null);
  };

  if (ws.loading)
    return (
      <div className="rb" style={{ padding: 24 }}>
        <p className="rb-status" role="status">
          {t('reports.builder.loading', { defaultValue: 'The report is loading...' })}
        </p>
      </div>
    );
  if (!ws.canEdit) {
    return (
      <div className="rb" style={{ padding: 24 }}>
        <p className="rb-notice rb-notice--error" role="alert">
          {t('reports.builder.noEdit', { defaultValue: 'You may not edit this report.' })}
        </p>
      </div>
    );
  }

  const sheetPx = mmToPx(paperBox(report.paper).width);
  const fitZoom = canvasWidth > 0 ? Math.max(0.4, Math.min(1.25, Math.floor(((canvasWidth - 48) / sheetPx) * 20) / 20)) : 0.8;
  const zoom = zoomChoice === 'fit' ? fitZoom : zoomChoice;
  const stepZoom = (direction: -1 | 1) =>
    setZoomChoice(() => {
      const next = direction > 0 ? ZOOMS.find(z => z > zoom + 0.001) : [...ZOOMS].reverse().find(z => z < zoom - 0.001);
      return next ?? zoom;
    });

  const paperKey = PAPER_PRESETS.find(p => p.size === report.paper.size && p.orientation === report.paper.orientation)?.key;

  return (
    <PageIdentityContext.Provider value={Number(pageId) || null}>
      <div className="rb rb--workspace">
        <header className="rb-bar">
          <button
            type="button"
            className="rb-btn rb-btn--icon"
            onClick={() => navigate('/reports')}
            aria-label={t('reports.builder.back', { defaultValue: 'All reports' })}
            title={t('reports.builder.back', { defaultValue: 'All reports' })}
          >
            <ArrowLeft size={14} />
          </button>
          <div className="rb-bar__title">
            <b>{t('reports.builder.title', { defaultValue: 'Report Builder' })}</b>
            <span className="rb-bar__sub">
              {report.title || ws.pageName} ·{' '}
              {ws.dirty
                ? t('reports.builder.unsaved', { defaultValue: 'unsaved changes' })
                : t('reports.builder.version', { defaultValue: 'Draft {{v}}', v: ws.versionLabel })}
              {' · '}
              {ws.publishedLabel
                ? t('reports.builder.published', { defaultValue: 'published {{v}}', v: ws.publishedLabel })
                : t('reports.builder.notPublished', { defaultValue: 'not published' })}
            </span>
          </div>
          <div className="rb-seg" role="group" aria-label={t('reports.page.paper', { defaultValue: 'Paper' })}>
            {PAPER_PRESETS.map(p => (
              <button
                key={p.key}
                type="button"
                aria-pressed={paperKey === p.key}
                onClick={() => ws.setReport({ ...report, paper: { ...report.paper, size: p.size, orientation: p.orientation } })}
              >
                {t(`reports.paper.${p.key}`, { defaultValue: `${p.size} ${p.orientation}` })}
              </button>
            ))}
          </div>
          <div className="rb-seg" role="group" aria-label={t('reports.builder.view', { defaultValue: 'View' })}>
            <button type="button" aria-pressed={mode === 'edit'} onClick={() => setMode('edit')}>
              {t('reports.builder.edit', { defaultValue: 'Edit' })}
            </button>
            <button type="button" aria-pressed={mode === 'page'} onClick={() => setMode('page')}>
              {t('reports.builder.pageView', { defaultValue: 'Page view' })}
            </button>
          </div>
          <button
            type="button"
            className="rb-btn rb-btn--icon"
            onClick={ws.undo}
            aria-label={t('reports.builder.undo', { defaultValue: 'Undo' })}
            title="Ctrl+Z"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="rb-btn rb-btn--icon"
            onClick={ws.redo}
            aria-label={t('reports.builder.redo', { defaultValue: 'Redo' })}
            title="Ctrl+Y"
          >
            <Redo2 size={14} />
          </button>
          <div className="rb-bar__right">
            <button type="button" className="rb-btn" onClick={() => setDialog('params')}>
              {t('reports.toolbar.params', { defaultValue: 'Test parameters' })}
            </button>
            <button type="button" className="rb-btn" onClick={() => setDialog('pdf')}>
              {t('reports.toolbar.pdf', { defaultValue: 'PDF preview' })}
            </button>
            <button type="button" className="rb-btn" onClick={() => setDialog('check')}>
              {t('reports.toolbar.check', { defaultValue: 'Check report' })}
            </button>
            <button type="button" className="rb-btn" onClick={() => void ws.save()} disabled={!ws.dirty} title="Ctrl+S">
              {t('reports.toolbar.save', { defaultValue: 'Save' })}
            </button>
            <button type="button" className="rb-btn rb-btn--primary" onClick={() => void doPublish()}>
              {t('reports.toolbar.publish', { defaultValue: 'Publish' })}
            </button>
          </div>
        </header>
        <div className="rb-cols">
          <Palette onAddBlock={key => addBlock(key)} onAddBandBlock={type => addBandBlock(type)} disabled={mode !== 'edit'} />
          <main
            ref={canvasRef as any}
            className={`rb-canvas${dropping ? ' is-drop' : ''}`}
            aria-label={t('reports.builder.pages', { defaultValue: 'Pages' })}
            onDragOver={onDragOver}
            onDragLeave={() => setDropping(false)}
            onDrop={onDrop}
            onClick={() => {
              if (mode === 'edit') setSelection(null);
            }}
          >
            <div className="rb-canvas__zoom">
              <button
                type="button"
                className="rb-btn rb-btn--icon"
                aria-label={t('reports.builder.zoomOut', { defaultValue: 'Zoom out' })}
                onClick={e => {
                  e.stopPropagation();
                  stepZoom(-1);
                }}
              >
                <ZoomOut size={14} />
              </button>
              <button
                type="button"
                className="rb-btn"
                aria-live="polite"
                title={t('reports.builder.zoomFit', { defaultValue: 'Fit to width' })}
                aria-pressed={zoomChoice === 'fit'}
                onClick={e => {
                  e.stopPropagation();
                  setZoomChoice('fit');
                }}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                className="rb-btn rb-btn--icon"
                aria-label={t('reports.builder.zoomIn', { defaultValue: 'Zoom in' })}
                onClick={e => {
                  e.stopPropagation();
                  stepZoom(1);
                }}
              >
                <ZoomIn size={14} />
              </button>
            </div>
            {(ws.error || ws.paramsError || notice) && (
              <div style={{ padding: '10px 16px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {ws.error && (
                  <p className="rb-notice rb-notice--error" role="alert">
                    {ws.error}
                  </p>
                )}
                {ws.paramsError && (
                  <p className="rb-notice" role="status">
                    {t('reports.params.failed', { defaultValue: 'Parameters could not be resolved: {{reason}}', reason: ws.paramsError })}
                  </p>
                )}
                {notice && (
                  <p className="rb-notice" role="status">
                    {notice}
                  </p>
                )}
              </div>
            )}
            <ReportDocument
              containers={containers}
              report={report}
              brand={ws.brand}
              running={running}
              mode={mode}
              pageId={Number(pageId)}
              zoom={zoom}
              selection={selection}
              onSelect={onSelect}
            />
          </main>
          <aside className="rb-pane" aria-label={t('reports.builder.properties', { defaultValue: 'Properties' })}>
            <div className="rb-tabs" role="tablist">
              {(['page', 'block', 'data'] as Tab[]).map(id => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
                  {t(`reports.tab.${id}`, { defaultValue: id })}
                </button>
              ))}
            </div>
            {tab === 'page' && (
              <PagePanel report={report} onChange={ws.setReport} isAdmin={isAdmin} brand={ws.brand} check={check} onOpenCheck={() => setDialog('check')} />
            )}
            {tab === 'block' &&
              (selection?.kind === 'band' ? (
                <BandPanel
                  kind={selection.band}
                  band={report[selection.band]}
                  parameters={report.parameters}
                  onChange={band => ws.setReport({ ...report, [selection.band]: band })}
                />
              ) : selectedBlock ? (
                <BlockPanel
                  container={selectedBlock.container}
                  component={selectedBlock.component}
                  datasets={datasets}
                  dataSources={dataSources}
                  onUpdateComponent={updateComponent}
                  onUpdateContainer={updateContainer}
                  onMove={move}
                  onDuplicate={duplicate}
                  onDelete={remove}
                />
              ) : (
                <p className="rb-hint">{t('reports.block.none', { defaultValue: 'Click a block on the page, the header or the footer.' })}</p>
              ))}
            {tab === 'data' && <DataPanel datasets={datasets} resolved={ws.resolved} parameters={report.parameters} onTestParams={() => setDialog('params')} />}
          </aside>
        </div>
        <ParamsDialog
          open={dialog === 'params'}
          onClose={() => setDialog(null)}
          parameters={report.parameters}
          values={ws.params}
          resolved={ws.resolved}
          error={ws.paramsError}
          onApply={ws.applyParams}
          tenants={tenants}
        />
        <PdfDialog
          open={dialog === 'pdf'}
          onClose={() => setDialog(null)}
          pageId={Number(pageId)}
          values={ws.params}
          published={published}
          dirty={ws.dirty}
          language={language}
        />
        <CheckDialog
          open={dialog === 'check'}
          onClose={() => setDialog(null)}
          pageId={Number(pageId)}
          layoutJson={() => useAppBuilderStore.getState().buildLayoutJson()}
          onResult={setCheck}
        />
      </div>
    </PageIdentityContext.Provider>
  );
};

export default ReportBuilder;
