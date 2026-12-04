import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// Cross-filter styles load before the tile and grid styles.
import '../../crossfilter/crossFilter.css';
import { AbsoluteGridTile } from './absolutegrid/AbsoluteGridTile';
import RGL, { Layout as RGLLayout } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { useCanvasScale, useCanvasDevice } from './canvasScale';
import { Container, ContainerComponent } from '../../types';
import { getComponentModule } from '../../modules/registry';
import { isVisibleForRoles, getCurrentUserRoles, isVisibleForGroups, getCurrentUserGroups } from '../../utils/textResolve';
import { autoCompactOf, dockingEnabledOf, dockingThresholdOf, snapSizeOf } from '../../utils/containerDefaults';
import type { CompactType, DockingHighlight } from './absolutegrid/absoluteGridTypes';
import {
  DEFAULT_HEIGHT,
  DEFAULT_WIDTH,
  GRID_MARGIN,
  GRID_PADDING,
  STACKED_BREAKPOINT,
  computeGridMetrics,
  snapDimensionTo,
  snapPositionTo
} from './absolutegrid/gridUnitMath';
import { computeColumnGeometry } from './absolutegrid/columnLayout';
import { buildAbsoluteGridLayout } from './absolutegrid/absoluteGridLayout';
import { computeSelectionHighlights } from './absolutegrid/selectionHighlights';
import { useMeasuredGridWidth } from './absolutegrid/useMeasuredGridWidth';
import { useGridLayoutCommit } from './absolutegrid/useGridLayoutCommit';
import { useGridDragHandlers } from './absolutegrid/useGridDragHandlers';
import { useTileSizeDialog } from './absolutegrid/useTileSizeDialog';
import { TileSizeDialog } from './absolutegrid/TileSizeDialog';
import { AbsoluteGridContainerTag } from './absolutegrid/AbsoluteGridContainerTag';
import { StackedGridView } from './absolutegrid/StackedGridView';
import { DockingHighlightLayer } from './absolutegrid/DockingHighlightLayer';
import { ColumnGuideLines } from './absolutegrid/ColumnGuideLines';

interface AbsoluteGridContainerProps {
  container: Container;
  onContainerClick: (container: Container) => void;
  onContainerSettings?: (container: Container) => void;
  isSelected: boolean;
  onComponentSelect: (component: ContainerComponent, containerId: string, options?: { append?: boolean; toggle?: boolean }) => void;
  onComponentSettingsClick: (component: ContainerComponent, containerId: string) => void;
  onDeleteContainer?: (containerId: string) => void;
  onCloneContainer?: (containerId: string) => void;
  onDeleteComponent?: (componentId: string, containerId: string) => void;
  onCloneComponent?: (componentId: string, containerId: string) => void;
  onUpdateContainer?: (containerId: string, updates: Partial<Container>) => void;
  onUpdateComponent?: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
  selectedComponentId: string | null;
  selectedComponentIds: string[];
  onTidyLayout?: (containerId: string) => void;
  editMode: boolean;
  onExternalDrop?: (event: React.DragEvent, containerId: string) => void;
}

export const AbsoluteGridContainer: React.FC<AbsoluteGridContainerProps> = ({
  container,
  onContainerClick,
  onContainerSettings,
  isSelected,
  onComponentSelect,
  onComponentSettingsClick,
  onDeleteContainer,
  onCloneContainer,
  onDeleteComponent,
  onCloneComponent,
  onUpdateComponent,
  selectedComponentId,
  selectedComponentIds,
  onTidyLayout,
  editMode,
  onExternalDrop
}) => {
  const canvasScale = useCanvasScale();
  const simulatedDevice = useCanvasDevice();
  const { attachContainerRef, containerWidth, storedWidth } = useMeasuredGridWidth(container.id, editMode);
  const [liveLayout, setLiveLayout] = useState<RGLLayout[]>([]);
  const latestLayoutRef = useRef<Map<string, RGLLayout>>(new Map());

  const snapSize = snapSizeOf(container);
  const autoCompact = autoCompactOf(container);
  const compactType: CompactType = autoCompact === 'vertical'
    ? 'vertical'
    : autoCompact === 'horizontal'
      ? 'horizontal'
      : null;
  const dockingEnabled = dockingEnabledOf(container);
  const dockingThreshold = dockingThresholdOf(container);

  const snapPosition = useCallback((value: number) => snapPositionTo(value, snapSize), [snapSize]);
  const snapDimension = useCallback((value: number) => snapDimensionTo(value, snapSize), [snapSize]);

  const metrics = useMemo(
    () => computeGridMetrics(containerWidth, storedWidth, snapSize),
    [containerWidth, snapSize, storedWidth]
  );

  // Column mode: tiles snap to N equal columns; below the minimum column width the view stacks them.
  const gridColumns = container.gridColumns && container.gridColumns > 0
    ? Math.min(6, container.gridColumns) : 0;
  const minColumnWidth = container.minColumnWidth ?? 320;
  // Stacking only happens in the view: the editor needs the real column geometry to stay editable.
  const columnsStacked = !editMode && gridColumns > 0 && metrics.width / gridColumns < minColumnWidth;
  const columnGeometry = useMemo(
    () => computeColumnGeometry(gridColumns, metrics.cols),
    [gridColumns, metrics.cols]
  );

  const layout: RGLLayout[] = useMemo(() => buildAbsoluteGridLayout({
    components: container.components,
    metrics,
    snapDimension,
    editMode,
    compactType,
    columnGeometry,
    columnsStacked
  }), [container.components, editMode, metrics, snapDimension, compactType, columnGeometry, columnsStacked]);

  useEffect(() => {
    setLiveLayout(layout.map(item => ({ ...item })));
    latestLayoutRef.current = new Map(layout.map(item => [String(item.i), { ...item }]));
  }, [layout, setLiveLayout]);

  const getLayoutForId = useCallback(
    (componentId: string): RGLLayout | undefined => {
      return liveLayout.find(item => item.i === componentId) ?? layout.find(item => item.i === componentId);
    },
    [layout, liveLayout]
  );

  const toPixelRect = useCallback(
    (item: RGLLayout) => ({
      gridX: snapPosition(item.x * metrics.colWidth),
      gridY: snapPosition(item.y * metrics.rowHeight),
      gridWidth: snapDimension(item.w * metrics.colWidth),
      gridHeight: snapDimension(item.h * metrics.rowHeight)
    }),
    [metrics, snapDimension, snapPosition]
  );

  const layoutRects = useMemo(() => {
    const source = liveLayout.length > 0 ? liveLayout : layout;
    const items = source.map(item => ({ id: String(item.i), rect: toPixelRect(item) }));
    const map = new Map(items.map(entry => [entry.id, entry.rect]));
    return { items, map };
  }, [layout, liveLayout, toPixelRect]);

  const selectionHighlights = useMemo(() => {
    if (!editMode || selectedComponentIds.length === 0) {
      return [] as DockingHighlight[];
    }
    return computeSelectionHighlights(selectedComponentIds, layoutRects, Math.max(dockingThreshold, snapSize));
  }, [dockingThreshold, editMode, layoutRects, selectedComponentIds, snapSize]);

  const { commitLayout, dockingHighlights } = useGridLayoutCommit({
    container,
    editMode,
    metrics,
    compactType,
    dockingEnabled,
    dockingThreshold,
    columnGeometry,
    columnsStacked,
    snapPosition,
    toPixelRect,
    setLiveLayout,
    latestLayoutRef,
    onUpdateComponent
  });

  const { sizeDialog, setSizeDialog, openSizeDialog, applySizeDialog } = useTileSizeDialog({
    container,
    editMode,
    metrics,
    getLayoutForId,
    toPixelRect,
    snapDimension,
    onUpdateComponent
  });

  const drag = useGridDragHandlers({ containerId: container.id, editMode, setLiveLayout, commitLayout, onExternalDrop });

  const containerStyle: React.CSSProperties = {
    border: editMode ? (isSelected ? '2px solid #3a6bbd' : '1px solid var(--apb-border)') : 'none',
    borderRadius: 'var(--apb-radius)',
    backgroundColor: editMode ? 'var(--apb-surface)' : 'transparent',
    padding: editMode ? '32px 16px 16px 16px' : '16px',
    marginBottom: editMode ? '16px' : '0',
    position: 'relative',
    minHeight: editMode ? '400px' : '200px',
    transition: 'border-color 0.2s ease',
    boxShadow: editMode ? '0 10px 35px rgba(15, 23, 42, 0.1)' : 'none'
  };

  const gridBackgroundStyle: React.CSSProperties = editMode
    ? {
        backgroundImage: 'radial-gradient(circle, #e8e9ec 1px, transparent 1px)',
        backgroundSize: '20px 20px',
        borderRadius: 'var(--apb-radius)',
        minHeight: '320px'
      }
    : {};

  // The editor's tablet/phone preview shows the stacking a phone gets.
  const simulatedStack = editMode && simulatedDevice !== null && simulatedDevice < STACKED_BREAKPOINT;
  if ((!editMode && metrics.width < STACKED_BREAKPOINT) || simulatedStack) {
    return (
      <StackedGridView
        container={container}
        containerRef={attachContainerRef}
        style={containerStyle}
        simulated={simulatedStack}
        isSelected={isSelected}
        selectedComponentId={selectedComponentId}
        selectedComponentIds={selectedComponentIds}
        onContainerClick={onContainerClick}
        onComponentSelect={onComponentSelect}
      />
    );
  }

  return (
    <div
      ref={attachContainerRef}
      className={`absolute-grid-container ${editMode ? 'edit-mode' : 'preview-mode'} ${isSelected ? 'selected' : ''}`}
      style={containerStyle}
      onClick={(event) => {
        event.stopPropagation();
        onContainerClick(container);
      }}
      onDragOver={drag.handleContainerDragOver}
      onDrop={drag.handleContainerDrop}
    >
      {editMode && (
        <AbsoluteGridContainerTag
          container={container}
          onContainerSettings={onContainerSettings}
          onTidyLayout={onTidyLayout}
          onCloneContainer={onCloneContainer}
          onDeleteContainer={onDeleteContainer}
        />
      )}

      <div style={{ position: 'relative' }}>
        <RGL
          className="absolute-grid-layout"
          style={gridBackgroundStyle}
          layout={liveLayout.length > 0 ? liveLayout : layout}
          width={metrics.width}
          cols={metrics.cols}
          rowHeight={metrics.rowHeight}
          margin={GRID_MARGIN}
          containerPadding={GRID_PADDING}
          isDraggable={editMode}
          isResizable={editMode}
          useCSSTransforms
          transformScale={canvasScale}
          resizeHandles={['se']}
          draggableHandle={editMode ? '.grid-item__toolbar' : undefined}
          draggableCancel={editMode ? '.grid-item__action' : undefined}
          /* Without compaction neighbours stay put and overlap is blocked (preventCollision); with compaction they give way.
             Column mode allows overlap so a tile can move into an occupied column; the commit de-collides per column. */
          preventCollision={columnGeometry ? false : !compactType}
          allowOverlap={Boolean(columnGeometry)}
          compactType={compactType ?? null}
          verticalCompact={Boolean(compactType)}
          autoSize={true}
          onDragStart={drag.handleDragStart}
          onDrag={drag.handleDrag}
          onDragStop={drag.handleDragStop}
          onResizeStart={drag.handleResizeStart}
          onResize={drag.handleResize}
          onResizeStop={drag.handleResizeStop}
        >
          {container.components.map((component) => {
            const module = getComponentModule(component.type);
            if (!module) {
              return null;
            }

            // Role/group visibility: hidden in the view, kept visible while editing.
            if (!editMode && (!isVisibleForRoles(component.properties?.visibleRoles, getCurrentUserRoles())
                || !isVisibleForGroups(component.properties?.visibleGroups, getCurrentUserGroups()))) {
              return null;
            }

            const layoutItem = getLayoutForId(component.id);
            const rect = layoutItem ? toPixelRect(layoutItem) : {
              gridWidth: component.gridWidth ?? DEFAULT_WIDTH,
              gridHeight: component.gridHeight ?? DEFAULT_HEIGHT
            };

            const isSelectedComponent = selectedComponentIds.includes(component.id) || selectedComponentId === component.id;
            const isDragging = drag.draggingId === component.id;

            // The outer wrapper must stay a plain div: react-grid-layout clones it with its ref, style and handlers.
            return (
              <div
                key={component.id}
                style={{
                  position: 'relative',
                  zIndex: isSelectedComponent ? 100 : (isDragging ? 99 : 1)
                }}
              >
                <AbsoluteGridTile
                  component={component}
                  module={module}
                  containerId={container.id}
                  editMode={editMode}
                  isSelected={isSelectedComponent}
                  isDragging={isDragging}
                  size={rect}
                  onSetSize={openSizeDialog}
                  onComponentSelect={onComponentSelect}
                  onComponentSettingsClick={onComponentSettingsClick}
                  onCloneComponent={onCloneComponent}
                  onDeleteComponent={onDeleteComponent}
                />
              </div>
            );
          })}
        </RGL>
        {editMode && (
          <DockingHighlightLayer dockingHighlights={dockingHighlights} selectionHighlights={selectionHighlights} />
        )}
        {editMode && columnGeometry && !columnsStacked && (
          <ColumnGuideLines geometry={columnGeometry} colWidth={metrics.colWidth} />
        )}
      </div>
      {sizeDialog && (
        <TileSizeDialog
          draft={sizeDialog}
          onChange={setSizeDialog}
          onApply={applySizeDialog}
          widthFollowsColumns={Boolean(columnGeometry)}
        />
      )}
    </div>
  );
};
