import React, { useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { hasPageContext } from '../../utils/pageContext';
import { resolveI18n, isVisibleForRoles, isVisibleForGroups, getCurrentUserRoles, getCurrentUserGroups } from '../../utils/textResolve';
import { CanvasContainerProps, renderPlacedContainer } from './pagecanvas/renderPlacedContainer';
import { CanvasScaleContext, CanvasDeviceContext } from './canvasScale';
import { StickyStackProvider } from './sticky/StickyStack';
import { useAppBuilderStore } from '../../store';
import { resolveCanvasMaxWidth } from '../../constants/grid';
import { widgetsOf } from '../../crossfilter/model';
import { useCanvasSelection } from './pagecanvas/useCanvasSelection';
import { useCanvasEditActions } from './pagecanvas/useCanvasEditActions';
import { useCanvasDropHandlers } from './pagecanvas/useCanvasDropHandlers';
import { PageFilterHeader } from '../../pagefilters/PageFilterHeader';
import { useCanvasSizeReporting } from './pagecanvas/useCanvasSizeReporting';
import { useCanvasThemeStyle } from './pagecanvas/useCanvasThemeStyle';
import { useCanvasStageScale } from './pagecanvas/useCanvasStageScale';
import { usePresentationBroadcast } from './pagecanvas/usePresentationBroadcast';
import { CanvasInsertSlot } from './pagecanvas/CanvasInsertSlot';
import { PageBlueprintPicker } from './pagecanvas/PageBlueprintPicker';
import { EmptyAppNotice } from './pagecanvas/EmptyAppNotice';
import { PageCrossFilterStrip } from './pagecanvas/PageCrossFilterStrip';
import './pagecanvas/edge.css';

export { cloneContainerData } from './pagecanvas/canvasCloning';

export const Canvas: React.FC = () => {
  const { t } = useTranslation();
  const containers = useAppBuilderStore(state => state.containers);
  const settings = useAppBuilderStore(state => state.settings);
  const location = useLocation();

  const editMode = useAppBuilderStore(state => state.mode === 'edit' || state.mode === 'split');
  const canvasViewport = useAppBuilderStore(state => state.canvasViewport);
  const canvasZoom = useAppBuilderStore(state => state.canvasZoom);
  const isDraggingPaletteItem = useAppBuilderStore(state => state.isDraggingPaletteItem);

  const canvasRef = useRef<HTMLDivElement>(null);
  const canvasInnerRef = useRef<HTMLDivElement>(null);
  const [insertPickerPos, setInsertPickerPos] = useState<number | null>(null);

  const selection = useCanvasSelection(containers, editMode);
  const actions = useCanvasEditActions(containers);
  const { canvasDropActive, setCanvasDropActive, handleCanvasBackgroundDrop, handleDrop } = useCanvasDropHandlers(containers, editMode);

  // Canvas width from the page settings; without one, full width (the default).
  const canvasMaxWidthStyle = useMemo(
    () => resolveCanvasMaxWidth(settings.canvasMaxWidth, settings.canvasMaxWidthType).css,
    [settings.canvasMaxWidth, settings.canvasMaxWidthType]
  );

  useCanvasSizeReporting(canvasInnerRef);
  const { resolvedThemeStyle, canvasStyle } = useCanvasThemeStyle(settings, editMode);
  const { deviceWidth, fluidRealWidth, simulatedWidth, effectiveScale, scaledFrame } = useCanvasStageScale({
    stageRef: canvasRef,
    editMode,
    canvasViewport,
    canvasZoom,
    canvasMaxWidth: settings.canvasMaxWidth,
    canvasMaxWidthType: settings.canvasMaxWidthType
  });
  usePresentationBroadcast(settings, resolvedThemeStyle);

  const renderInsertButton = (position: number) => {
    if (!editMode) {
      return null;
    }
    return (
      <CanvasInsertSlot
        key={`add-container-${position}`}
        isOpen={insertPickerPos === position}
        isDraggingPaletteItem={isDraggingPaletteItem}
        onToggle={() => setInsertPickerPos(prev => (prev === position ? null : position))}
        onAddBlank={() => {
          setInsertPickerPos(null);
          actions.handleAddContainer(position);
        }}
        onInsertBlueprint={blueprint => {
          actions.handleInsertSectionBlueprint(position, blueprint);
          setInsertPickerPos(null);
        }}
      />
    );
  };

  // Page cross-filters sit under the block holding the page's filter bar (else at the top) and stick along with it.
  const crossFilterOn = !editMode && settings.crossFilter === 'on';
  const stripAfter = useMemo(
    () => (crossFilterOn ? containers.slice(0, 3).findIndex(c => widgetsOf(c).some(w => w.type === 'filterbar' && w.properties?.displayMode !== 'table')) : -1),
    [crossFilterOn, containers]
  );

  const layoutPropsFor = (container: CanvasContainerProps['container']): CanvasContainerProps => ({
    container,
    onContainerClick: selection.handleContainerClick,
    onContainerSettings: selection.handleContainerSettings,
    isSelected: selection.selectedContainer?.id === container.id,
    onComponentSelect: selection.handleComponentSelect,
    onComponentSettingsClick: selection.handleComponentSettingsClick,
    onDeleteContainer: actions.handleDeleteContainer,
    onCloneContainer: actions.handleCloneContainer,
    onDeleteComponent: actions.handleDeleteComponent,
    onCloneComponent: actions.handleCloneComponent,
    onUpdateContainer: actions.handleUpdateContainer,
    onUpdateComponent: actions.handleUpdateComponent,
    selectedComponentId: selection.selectedComponent?.component.id ?? null,
    selectedComponentIds: selection.selectedComponents.filter(entry => entry.containerId === container.id).map(entry => entry.component.id),
    editMode,
    onExternalDrop: handleDrop
  });

  return (
    <div
      ref={canvasRef}
      className={`app-builder-canvas-outer ${settings.presentationPreset === 'workbench' ? 'apb-workbench-canvas' : ''}
        ${!editMode && (settings as any).canvasSurface === 'edge' ? 'apb-edge-canvas' : ''}
        ${editMode ? 'edit-mode' : 'preview-mode'}`}
      style={{ ...resolvedThemeStyle, ...canvasStyle }}
      onClick={() => {
        setInsertPickerPos(null);
        selection.handleCanvasBackgroundClick();
      }}
      onDragOver={e => {
        e.preventDefault();
        if (editMode && isDraggingPaletteItem) setCanvasDropActive(true);
      }}
      onDragLeave={e => {
        if (e.currentTarget === e.target) setCanvasDropActive(false);
      }}
      onDrop={handleCanvasBackgroundDrop}
    >
      <div
        ref={canvasInnerRef}
        className={`app-builder-canvas-inner ${deviceWidth ? 'ab-canvas-framed' : ''}`}
        data-scaled={effectiveScale !== 1 ? 'true' : undefined}
        style={{
          maxWidth: deviceWidth ? `${deviceWidth}px` : fluidRealWidth ? 'none' : canvasMaxWidthStyle,
          width: simulatedWidth ? `${simulatedWidth}px` : '100%',
          // Scaled: anchor top-left, shrink the footprint to the drawn size and centre it, so no horizontal scrollbar appears.
          margin: scaledFrame ? `0 ${-Math.round(scaledFrame.width * (1 - effectiveScale))}px 0 ${scaledFrame.offset}px` : '0 auto',
          transform: effectiveScale !== 1 ? `scale(${effectiveScale})` : undefined,
          transformOrigin: effectiveScale !== 1 ? (scaledFrame ? 'top left' : 'top center') : undefined,
          // Page setting canvasSurface "card": the page content sits on one surface instead of loose tiles.
          ...(!editMode && (settings as any).canvasSurface === 'card'
            ? {
                backgroundColor: 'var(--apb-surface, #ffffff)',
                border: '1px solid var(--apb-border, #e8e9ec)',
                borderRadius: 'var(--apb-radius)',
                padding: '24px',
                boxSizing: 'border-box' as const
              }
            : {})
        }}
      >
        <StickyStackProvider>
          {/* "Time range & filters" of the page (settings.pageFilters): fixed at the top, nothing on pages without it */}
          <PageFilterHeader editMode={editMode} />
          <CanvasScaleContext.Provider value={effectiveScale}>
            <CanvasDeviceContext.Provider value={deviceWidth}>
              {renderInsertButton(0)}
              {crossFilterOn && stripAfter < 0 && <PageCrossFilterStrip />}
              {!editMode && !hasPageContext(settings, new URLSearchParams(location.search)) ? (
                <section className="apb-record-panel" role="status">
                  <h1>{resolveI18n(settings.title || '', t)}</h1>
                  <h2>{t('editor.contextRequired')}</h2>
                  <p>{resolveI18n(settings.missingContextMessage || 't:editor.contextRequiredHelp', t)}</p>
                </section>
              ) : (
                containers.map((container, index) => {
                  // Container visibility (roles/groups): hidden in the view, always shown in the editor so it stays maintainable.
                  if (
                    !editMode &&
                    (!isVisibleForRoles((container as any).visibleRoles, getCurrentUserRoles()) ||
                      !isVisibleForGroups((container as any).visibleGroups, getCurrentUserGroups()))
                  ) {
                    return null;
                  }
                  return (
                    <React.Fragment key={container.id}>
                      {renderPlacedContainer({ layoutProps: layoutPropsFor(container), onTidyLayout: actions.handleTidyContainerLayout })}
                      {crossFilterOn && index === stripAfter && <PageCrossFilterStrip after={container} />}
                      {renderInsertButton(index + 1)}
                    </React.Fragment>
                  );
                })
              )}

              {containers.length === 0 && editMode && (
                <PageBlueprintPicker dropActive={canvasDropActive || isDraggingPaletteItem} onApply={actions.handleApplyPageBlueprint} />
              )}

              {containers.length === 0 && !editMode && <EmptyAppNotice />}
            </CanvasDeviceContext.Provider>
          </CanvasScaleContext.Provider>
        </StickyStackProvider>
      </div>
    </div>
  );
};
