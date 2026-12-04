import React, { useCallback, useState } from 'react';
import type { Layout as RGLLayout } from 'react-grid-layout';

type DragHandlerParams = {
  containerId: string;
  editMode: boolean;
  setLiveLayout: React.Dispatch<React.SetStateAction<RGLLayout[]>>;
  commitLayout: (nextLayout: RGLLayout[], movedId?: string) => void;
  onExternalDrop?: (event: React.DragEvent, containerId: string) => void;
};

/** Grid drag/resize callbacks plus palette drops onto the container; tracks the tile being dragged. */
export const useGridDragHandlers = ({ containerId, editMode, setLiveLayout, commitLayout, onExternalDrop }: DragHandlerParams) => {
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const handleDragStart = useCallback((_layoutItems: RGLLayout[], _oldItem: RGLLayout, newItem: RGLLayout) => {
    setDraggingId(String(newItem.i));
  }, []);

  const handleDrag = useCallback((nextLayout: RGLLayout[]) => {
    setLiveLayout(nextLayout.map(item => ({ ...item })));
  }, [setLiveLayout]);

  const handleDragStop = useCallback((nextLayout: RGLLayout[], _oldItem?: RGLLayout, newItem?: RGLLayout) => {
    setDraggingId(null);
    // Only while dragging may the dragged component change its column.
    commitLayout(nextLayout, newItem ? String(newItem.i) : undefined);
  }, [commitLayout]);

  const handleResizeStart = useCallback((_layoutItems: RGLLayout[], _oldItem: RGLLayout, newItem: RGLLayout) => {
    setDraggingId(String(newItem.i));
  }, []);

  const handleResize = useCallback((nextLayout: RGLLayout[]) => {
    setLiveLayout(nextLayout.map(item => ({ ...item })));
  }, [setLiveLayout]);

  const handleResizeStop = useCallback((nextLayout: RGLLayout[]) => {
    setDraggingId(null);
    // A resize never changes the column (no movedId): only heights and y positions are taken over.
    commitLayout(nextLayout);
  }, [commitLayout]);

  const handleContainerDragOver = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    if (!editMode) {
      return;
    }
    // Allow the drop; the drop handler validates the data.
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }, [editMode]);

  const handleContainerDrop = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    if (!editMode) {
      return;
    }

    const isNew = event.dataTransfer.getData('isNew') === 'true';
    if (!isNew) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    onExternalDrop?.(event, containerId);
    setDraggingId(null);
  }, [editMode, onExternalDrop, containerId]);

  return {
    draggingId,
    handleDragStart,
    handleDrag,
    handleDragStop,
    handleResizeStart,
    handleResize,
    handleResizeStop,
    handleContainerDragOver,
    handleContainerDrop
  };
};
