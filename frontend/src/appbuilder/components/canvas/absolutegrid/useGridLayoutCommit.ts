import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Layout as RGLLayout } from 'react-grid-layout';
import type { Container, ContainerComponent } from '../../../types';
import type { ColumnGeometry, CompactType, DockingHighlight, GridMetrics, PixelRect } from './absoluteGridTypes';
import { compact, correctBounds } from './absoluteGridLayout';
import { snapItemsToColumns } from './columnLayout';
import { dockRects } from './dockingSnap';
import { convertPxToUnits } from './gridUnitMath';
import { storedGeometryFor } from './storedGeometry';

type LayoutCommitParams = {
  container: Container;
  editMode: boolean;
  metrics: GridMetrics;
  compactType: CompactType;
  dockingEnabled: boolean;
  dockingThreshold: number;
  columnGeometry: ColumnGeometry | null;
  columnsStacked: boolean;
  snapPosition: (value: number) => number;
  toPixelRect: (item: RGLLayout) => PixelRect;
  setLiveLayout: React.Dispatch<React.SetStateAction<RGLLayout[]>>;
  latestLayoutRef: React.MutableRefObject<Map<string, RGLLayout>>;
  onUpdateComponent?: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
};

/** Commits a finished drag/resize: bounds, compaction, docking and column snapping, then persists changed tiles. */
export const useGridLayoutCommit = ({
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
}: LayoutCommitParams) => {
  const [dockingHighlights, setDockingHighlights] = useState<DockingHighlight[]>([]);
  const dockingHighlightTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dockingHighlightTimeoutRef.current !== null) {
        window.clearTimeout(dockingHighlightTimeoutRef.current);
        dockingHighlightTimeoutRef.current = null;
      }
    };
  }, []);

  const commitLayout = useCallback(
    // movedId: the component the user actively dragged; in column mode only it may change column.
    (nextLayout: RGLLayout[], movedId?: string) => {
      if (!editMode || !onUpdateComponent) {
        return;
      }
      // Stacked columns are purely a presentation form - store nothing.
      if (columnsStacked) {
        return;
      }

      const clonedLayout = nextLayout.map(item => ({ ...item }));
      const boundedLayout = typeof correctBounds === 'function' ? correctBounds(clonedLayout, { cols: metrics.cols }) : clonedLayout;
      const compactedLayout = typeof compact === 'function' && compactType ? compact(boundedLayout, compactType, metrics.cols) : boundedLayout;

      const previous = latestLayoutRef.current;
      const compactedClones: RGLLayout[] = compactedLayout.map((item: RGLLayout) => ({ ...item }));

      let neighborHighlights: DockingHighlight[] = [];

      const rectInfo = compactedClones.map(item => ({
        item,
        rect: toPixelRect(item)
      }));

      if (dockingEnabled && rectInfo.length > 1) {
        neighborHighlights = dockRects(rectInfo, dockingThreshold, metrics.width, snapPosition);
        rectInfo.forEach(({ item, rect }) => {
          item.x = Math.max(0, convertPxToUnits(rect.gridX, metrics.colWidth, 0));
          item.y = Math.max(0, convertPxToUnits(rect.gridY, metrics.rowHeight, 0));
        });
      }

      // Column mode: snap the live view onto the final columns now, otherwise RGL's sideways shift stays visible.
      if (columnGeometry && !columnsStacked) {
        snapItemsToColumns(compactedClones, container.components, columnGeometry, metrics.refColWidth, movedId);
        // Refresh the pixel rects, otherwise the old (overlapping) y would be stored.
        rectInfo.forEach(({ item, rect }) => {
          rect.gridY = snapPosition(item.y * metrics.rowHeight);
        });
      }

      setLiveLayout(compactedClones);
      const primaryHighlights: DockingHighlight[] = [];
      const updates: Array<{ id: string; updates: Partial<ContainerComponent> }> = [];

      rectInfo.forEach(({ item, rect }) => {
        const prev = previous.get(String(item.i));
        if (!prev || prev.x !== item.x || prev.y !== item.y || prev.w !== item.w || prev.h !== item.h) {
          updates.push({
            id: String(item.i),
            updates: storedGeometryFor(item, rect, container.components, metrics, columnGeometry, movedId)
          });
          primaryHighlights.push({
            key: `primary-${item.i}`,
            rect,
            label: String(item.i)
          });
        }
      });

      if (updates.length === 0) {
        latestLayoutRef.current = new Map(compactedClones.map(item => [String(item.i), { ...item }]));
        return;
      }

      updates.forEach(({ id, updates: componentUpdates }) => {
        onUpdateComponent(id, container.id, componentUpdates);
      });

      latestLayoutRef.current = new Map(compactedClones.map(item => [String(item.i), { ...item }]));

      if (dockingHighlightTimeoutRef.current !== null) {
        window.clearTimeout(dockingHighlightTimeoutRef.current);
        dockingHighlightTimeoutRef.current = null;
      }

      const combinedHighlights: DockingHighlight[] = [];
      const highlightKeys = new Set<string>();

      [...primaryHighlights, ...neighborHighlights].forEach(entry => {
        const key = `${entry.key}-${Date.now()}`;
        if (!highlightKeys.has(key)) {
          highlightKeys.add(key);
          combinedHighlights.push({ ...entry, key });
        }
      });

      if (combinedHighlights.length > 0) {
        setDockingHighlights(combinedHighlights);
        dockingHighlightTimeoutRef.current = window.setTimeout(() => {
          setDockingHighlights([]);
          dockingHighlightTimeoutRef.current = null;
        }, 400);
      } else {
        setDockingHighlights([]);
      }
    },
    [
      compactType,
      container.id,
      container.components,
      dockingEnabled,
      dockingThreshold,
      editMode,
      metrics,
      onUpdateComponent,
      setLiveLayout,
      latestLayoutRef,
      snapPosition,
      toPixelRect,
      columnGeometry,
      columnsStacked
    ]
  );

  return { commitLayout, dockingHighlights };
};
