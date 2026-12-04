import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useLocation } from 'react-router-dom';
import { shallow } from 'zustand/shallow';
import './studio.css';
import { LeftDock } from './shell/LeftDock';
import { InspectorDock } from './shell/InspectorDock';
import { BottomDock, BottomDockTab } from './components/panels/BottomDock';
import { PreviewSimulatorBar } from './components/panels/PreviewSimulatorBar';
import { analyzePageLineage } from './utils/lineageAnalyzer';
import { usePageName } from './utils/usePageName';
import type { ContainerComponent } from './types';
import { useAppBuilderStore } from './store';
import { usePageDataBridge } from './hooks/usePageData';
import { useRoutePageParams } from './hooks/useRoutePageParams';
import { PageIdentityContext } from './hooks/PageIdentityContext';
import { getAllComponentTypes } from './modules';
import PageCheckDialog from './components/PageCheckDialog';
import { StudioOverlays } from './shell/StudioOverlays';
import './components/pagebar/pageBar.css';
import { useStatusText } from './components/pagebar/PageBar';
import { pageStatus } from './components/pagebar/pageStatus';
import { useUnsavedChanges } from './components/pagebar/useUnsavedChanges';
import { TileChromeContext } from './components/tiles/tileEvents';
import { useAuth } from '../context/AuthContext';
import { useEditPermission } from './shell/useEditPermission';
import { usePageLayoutPersistence } from './shell/usePageLayoutPersistence';
import { useStudioOverlayState } from './shell/useStudioOverlayState';
import { resolveSelectedComponents } from './shell/selectedComponents';
import { useInspectorEditActions } from './shell/useInspectorEditActions';
import { useLineageNavigation } from './shell/useLineageNavigation';
import { useStudioBootstrap } from './shell/useStudioBootstrap';
import { useStudioPageContext } from './shell/useStudioPageContext';
import { useSelectionActions } from './shell/useSelectionActions';
import { useWidgetInsertion } from './shell/useWidgetInsertion';
import { useStudioShortcuts } from './shell/useStudioShortcuts';
import { useStudioPaletteActions } from './shell/useStudioPaletteActions';
import { usePreviewSimulation } from './shell/usePreviewSimulation';
import { useSplitDivider } from './shell/useSplitDivider';
import { useInspectorResize } from './shell/useInspectorResize';
import { useDebugErrorCount } from './shell/useDebugErrorCount';
import { useCanvasContextMenu } from './shell/useCanvasContextMenu';
import { StudioToolbar, PreviewDevice } from './shell/StudioToolbar';
import { EditSwitch } from './shell/EditSwitch';
import { StatusPill } from './shell/StatusPill';
import { RecoveryBanner } from './shell/RecoveryBanner';
import { SaveCommentDialog } from './shell/SaveCommentDialog';
import { ActivityRail } from './shell/ActivityRail';
import { CanvasViewControls } from './shell/CanvasViewControls';
import { SelectionBreadcrumbBar } from './shell/SelectionBreadcrumbBar';
import { BuilderStage } from './shell/BuilderStage';

interface AppBuilderProps {
  designId?: string; // unused in page-based editor
}

const AppBuilder: React.FC<AppBuilderProps> = ({ designId }) => {
  const { t } = useTranslation();
  const params = useParams();
  const { getBackendUrl, getApiHeaders, user } = useAuth() as any;
  const pageId = (params as any)?.pageId as string | undefined;
  const location = useLocation();
  const routeContextReady = useRoutePageParams(pageId, location.search);
  useStudioPageContext(pageId);

  // Queries in the builder run on demand in the query editor; view mode loads lazy queries on first use like the viewer.
  const viewing = useAppBuilderStore(state => state.mode === 'preview');
  usePageDataBridge(undefined, true, viewing);

  // Open in view mode with the expert palette folded.
  useEffect(() => {
    const store = useAppBuilderStore.getState();
    store.setMode('preview');
    store.setActiveSidebar('none');
  }, [pageId]);

  const { dirty, markSaved } = useUnsavedChanges();
  const editRight = useEditPermission(pageId, getBackendUrl, getApiHeaders);
  // 'mobile' renders the preview in a 390px frame, where the containers stack as on a phone.
  const [previewDevice, setPreviewDevice] = useState<PreviewDevice>('desktop');
  // The page's name from the page list; settings.title is often empty.
  const storedPageName = usePageName(pageId);
  const [bottomDockTab, setBottomDockTab] = useState<BottomDockTab | null>(null);
  const toggleBottomDockTab = useCallback((tab: BottomDockTab) => {
    setBottomDockTab((prev) => (prev === tab ? null : tab));
  }, []);
  const debugErrorCount = useDebugErrorCount();
  const overlays = useStudioOverlayState();
  const { setFocusWidgetOpen, setQuickInsertOpen } = overlays;

  const {
    containers, settings, selectedContainerId, selectedComponentRefs, clearSelection, mode, setMode, showLeftPanel,
    showRightPanel, toggleRightPanel, revisions, currentRevisionId, loadingState, errorState, selectContainer, selectComponent,
  } = useAppBuilderStore(
    (state) => ({
      containers: state.containers,
      settings: state.settings,
      selectedContainerId: state.selectedContainerId,
      selectedComponentRefs: state.selectedComponents,
      clearSelection: state.clearSelection,
      mode: state.mode,
      setMode: state.setMode,
      showLeftPanel: state.showLeftPanel,
      showRightPanel: state.showRightPanel,
      toggleRightPanel: state.toggleRightPanel,
      revisions: state.revisions,
      currentRevisionId: state.currentRevisionId,
      loadingState: state.loading,
      errorState: state.errors,
      selectContainer: state.selectContainer,
      selectComponent: state.selectComponent,
    }),
    shallow
  );
  const pageQueriesMap = useAppBuilderStore((state: any) => state.pageQueries ?? {});
  const loading = loadingState.page;
  const error = errorState.page;

  const selectedComponents = useMemo(
    () => resolveSelectedComponents(containers, selectedComponentRefs),
    [containers, selectedComponentRefs]
  );
  const selectedComponent = selectedComponents.length ? selectedComponents[selectedComponents.length - 1] : null;
  const selectedContainer = useMemo(
    () => (selectedContainerId ? containers.find((container) => container.id === selectedContainerId) ?? null : null),
    [containers, selectedContainerId]
  );
  const currentRevision = useMemo(
    () => (currentRevisionId ? revisions.find((revision) => revision.id === currentRevisionId) ?? null : null),
    [currentRevisionId, revisions]
  );
  const currentLayoutSnapshot = useMemo(
    () => useAppBuilderStore.getState().buildLayoutJson(),
    [containers, settings, pageQueriesMap]
  );
  const { recovery, loadedDesignId, fetchDesign, save, diff, handleSelectRevision } = usePageLayoutPersistence({
    pageId, dirty, markSaved, currentLayoutSnapshot, currentRevisionId,
  });

  useStudioBootstrap();
  // The palette lists the registry's widgets, custom widgets included once loaded.
  const availableComponents = getAllComponentTypes();
  const inspector = useInspectorEditActions(selectedComponents);
  const insertion = useWidgetInsertion();
  const selection = useSelectionActions(selectedComponents, selectedComponent, selectedContainer);
  const handleOpenFocusForComponent = useCallback((containerId: string, component: ContainerComponent) => {
    selectContainer(containerId, { resetComponentSelection: false });
    selectComponent({ containerId, componentId: component.id }, { replace: true });
    setFocusWidgetOpen(true);
  }, [selectContainer, selectComponent, setFocusWidgetOpen]);

  useStudioShortcuts({
    mode, setMode, selectedComponent, selectedContainer, overlays, showSaveDialog: save.showSaveDialog,
    handleSave: save.handleSave, ...selection, clearSelection,
  });
  const studioPaletteActions = useStudioPaletteActions({
    mode, setMode, pageId, selectedComponent, overlays, openBottomDock: setBottomDockTab, save: save.handleSave,
  });
  const { previewSimulation, setPreviewSimulation, previewSimKey } = usePreviewSimulation(mode);
  const split = useSplitDivider();
  const isResizing = useInspectorResize();

  // Close the focus editor when its component disappears (deleted or undone).
  useEffect(() => {
    if (overlays.focusWidgetOpen && !selectedComponent) {
      setFocusWidgetOpen(false);
    }
  }, [overlays.focusWidgetOpen, selectedComponent]);

  const lineageMeta = useMemo(() => {
    try {
      return analyzePageLineage(JSON.parse(currentLayoutSnapshot));
    } catch {
      return analyzePageLineage({ containers, settings });
    }
  }, [currentLayoutSnapshot, containers, settings]);
  const { handleJumpToComponentId, handleInspectLineageNode } = useLineageNavigation();
  const handleEnterSplitMode = useCallback(() => {
    setMode('split');
    toggleRightPanel(false);
  }, [setMode, toggleRightPanel]);

  const isPreview = mode === 'preview';
  const isVisualEditable = mode === 'edit' || mode === 'split';
  // Editing is offered only to who may edit this page (the server's verdict; it checks again on every save).
  const canEdit = editRight === 'allowed';
  const status = pageStatus(revisions, dirty, !!errorState.revisions);
  const statusText = useStatusText();
  const tileChrome = useMemo(() => ({ canEdit, menuInView: true, inBuilder: true }), [canEdit]);
  // Without the right to edit the builder stays in view mode, whatever asked for edit mode.
  useEffect(() => {
    if (editRight !== 'allowed' && mode !== 'preview') setMode('preview');
  }, [editRight, mode, setMode]);

  const onCanvasContextMenu = useCanvasContextMenu({
    enabled: isVisualEditable, selectedComponent, selectedContainer, setContextMenu: overlays.setContextMenu,
  });
  const focusEntityId = selectedComponent?.component.id ?? selectedContainer?.id ?? null;
  const designReady = routeContextReady && loadedDesignId === (pageId ?? 'default') && !loading;
  const shouldShowQueryPanel = designReady && !error && isVisualEditable;
  const pageIdentity = Number.isSafeInteger(Number(pageId)) && Number(pageId) > 0 ? Number(pageId) : null;
  const editSwitch = canEdit ? <EditSwitch editing={!isPreview} onToggle={() => setMode(isPreview ? 'edit' : 'preview')} /> : null;
  const statusPill = canEdit ? <StatusPill status={statusText(status)} /> : null;
  const stage = (
    <PageIdentityContext.Provider value={pageIdentity}>
      <BuilderStage
        editRight={editRight}
        pageId={pageId}
        designReady={designReady}
        error={error}
        onRetry={() => fetchDesign(designId || '')}
        mode={mode}
        canvasKey={`${pageId}:${location.search}`}
        previewSimKey={previewSimKey}
        focusEntityId={focusEntityId}
        lineageFocusId={overlays.lineageFocusId}
        onInspectLineageNode={handleInspectLineageNode}
        split={split}
      />
    </PageIdentityContext.Provider>
  );

  return (
    <TileChromeContext.Provider value={tileChrome}>
    <div className="app-builder ab-studio">
      <StudioToolbar
        mode={mode}
        setMode={setMode}
        pageId={pageId}
        pageTitle={settings.title || storedPageName || t('menu.appbuilder', { defaultValue: 'App Builder' })}
        previewTitle={settings.title || storedPageName || t('editor.appPreview', { defaultValue: 'App preview' })}
        statusPill={statusPill}
        editSwitch={editSwitch}
        currentRevision={currentRevision}
        onSelectRevision={handleSelectRevision}
        previewDevice={previewDevice}
        setPreviewDevice={setPreviewDevice}
        historyOpen={overlays.historyOpen}
        setHistoryOpen={overlays.setHistoryOpen}
        hasSelectedComponent={Boolean(selectedComponent)}
        focusWidgetOpen={overlays.focusWidgetOpen}
        onOpenFocus={() => setFocusWidgetOpen(true)}
        onEnterSplit={handleEnterSplitMode}
        onOpenLineage={() => {
          overlays.setLineageFocusId(selectedComponent ? `widget:${selectedComponent.component.id}` : null);
          setMode('lineage');
        }}
        consoleActive={bottomDockTab === 'console'}
        debugErrorCount={debugErrorCount}
        onToggleConsole={() => toggleBottomDockTab('console')}
        generateOpen={overlays.generateOpen}
        onOpenGenerate={() => overlays.setGenerateOpen(true)}
        onOpenCheck={() => overlays.setCheckOpen(true)}
        saveDisabled={loading || save.saving}
        canPublish={status.canPublish}
        onSave={() => { save.setPublishAfterSave(false); void save.handleSave(); }}
        onPublish={() => { void save.handlePublish(); }}
      />

      {recovery.recoveryCandidate && (
        <RecoveryBanner
          candidate={recovery.recoveryCandidate}
          onRestore={recovery.handleRestoreRecovery}
          onDismiss={recovery.handleDismissRecovery}
        />
      )}

      {overlays.checkOpen && pageId && (
        <PageCheckDialog
          pageId={pageId}
          pageName={settings.title || storedPageName || t('editor.pageFallbackName', { defaultValue: 'Page {{id}}', id: pageId })}
          editorLayout={() => JSON.parse(useAppBuilderStore.getState().buildLayoutJson())}
          onClose={() => overlays.setCheckOpen(false)}
        />
      )}

      {save.showSaveDialog && (
        <SaveCommentDialog
          publishAfterSave={save.publishAfterSave}
          author={save.saveAuthor || (user?.username || 'user')}
          comment={save.saveComment}
          setComment={save.setSaveComment}
          saving={save.saving}
          onCancel={save.dismissSaveDialog}
          onConfirm={() => { void save.confirmSave(); }}
          onShowDiff={() => { void diff.showLayoutDiff(); }}
        />
      )}

      <div
        className="app-builder-content ab-workspace"
        style={{ cursor: isResizing ? 'col-resize' : 'default' }}
      >
        {!isPreview && <ActivityRail />}

        {!isPreview && showLeftPanel && (
          <LeftDock
            availableComponents={availableComponents}
            onAddContainer={insertion.handleAddEmptyContainer}
            onOpenFocusEditor={handleOpenFocusForComponent}
            onOpenQuickInsert={() => setQuickInsertOpen(true)}
            onQuickInsertWidget={insertion.handleQuickInsertWidget}
            onOpenStateDock={() => setBottomDockTab('state')}
          />
        )}

        <div className="main-canvas-area ab-canvas-stage" data-edit={isVisualEditable ? 'true' : undefined}>
          {isPreview && (
            <PreviewSimulatorBar
              availableRoles={lineageMeta.referencedRoles}
              suggestedParams={lineageMeta.referencedParams}
              simulation={previewSimulation}
              onChange={setPreviewSimulation}
            />
          )}

          {isVisualEditable && (
            <CanvasViewControls onOpenQuickInsert={() => setQuickInsertOpen(true)} onOpenShortcuts={() => overlays.setShortcutsOpen(true)} />
          )}

          <div className="ab-canvas-viewport" onContextMenu={onCanvasContextMenu}>
            {isPreview && previewDevice === 'mobile' ? (
              <div className="ab-mobile-frame-wrap">
                <div className="ab-mobile-frame">{stage}</div>
              </div>
            ) : stage}
          </div>

          {isVisualEditable && (
            <SelectionBreadcrumbBar
              selectedContainer={selectedContainer}
              selectedComponent={selectedComponent}
              clipboardWidget={selection.clipboardWidget}
              onOpenFocus={() => setFocusWidgetOpen(true)}
              onMove={selection.handleMoveSelected}
              onDuplicate={selection.handleDuplicateSelected}
              onCopy={selection.handleCopySelectedWidget}
              onPaste={selection.handlePasteWidget}
              onDelete={selection.handleDeleteSelected}
            />
          )}

          {(shouldShowQueryPanel || bottomDockTab !== null || isPreview || mode === 'lineage' || mode === 'code') && (
            <BottomDock
              activeTab={bottomDockTab}
              onSelectTab={setBottomDockTab}
              debugErrorCount={debugErrorCount}
              showQueriesTab={shouldShowQueryPanel}
              onJumpToComponent={handleJumpToComponentId}
            />
          )}
        </div>

        {!isPreview && showRightPanel && (
          <InspectorDock
            selectedContainer={selectedContainer}
            selectedComponent={selectedComponent}
            selectedComponents={selectedComponents}
            onUpdateContainer={inspector.handleUpdateContainer}
            onUpdateComponent={inspector.handleUpdateComponent}
            onOpenFocusEditor={selectedComponent ? () => setFocusWidgetOpen(true) : undefined}
            canAlignSelection={inspector.canAlignSelection}
            alignmentDisabledReason={inspector.alignmentDisabledReason}
            onAlignComponents={inspector.handleAlignSelectedComponents}
            batchResize={inspector.batchResize}
          />
        )}
      </div>

      <StudioOverlays
        overlays={overlays}
        pageId={pageId}
        pageIdentity={pageIdentity}
        mode={mode}
        setMode={setMode}
        selectedComponent={selectedComponent}
        selectedContainer={selectedContainer}
        onUpdateContainer={inspector.handleUpdateContainer}
        onUpdateComponent={inspector.handleUpdateComponent}
        availableComponents={availableComponents}
        paletteActions={studioPaletteActions}
        onInsertWidget={insertion.handleQuickInsertWidget}
        onInsertBlueprint={insertion.handleInsertSectionBlueprint}
        currentLayoutSnapshot={currentLayoutSnapshot}
        onEnterSplit={handleEnterSplitMode}
        selection={selection}
        jsonDiff={diff.showJsonDiff ? diff.jsonDiff.lines : null}
        onCloseJsonDiff={() => diff.setShowJsonDiff(false)}
      />
    </div>
    </TileChromeContext.Provider>
  );
};

export default AppBuilder;
