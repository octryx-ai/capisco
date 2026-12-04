import { useCallback, useState } from 'react';
import type { Layout as RGLLayout } from 'react-grid-layout';
import type { Container, ContainerComponent } from '../../../types';
import type { GridMetrics, PixelRect } from './absoluteGridTypes';

export type TileSizeDraft = { componentId: string; width: string; height: string };

type TileSizeDialogParams = {
  container: Container;
  editMode: boolean;
  metrics: GridMetrics;
  getLayoutForId: (componentId: string) => RGLLayout | undefined;
  toPixelRect: (item: RGLLayout) => PixelRect;
  snapDimension: (value: number) => number;
  onUpdateComponent?: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
};

/** State of the "Set size" dialog, which replaces window.prompt (native dialogs fail in embedded browsers). */
export const useTileSizeDialog = ({
  container,
  editMode,
  metrics,
  getLayoutForId,
  toPixelRect,
  snapDimension,
  onUpdateComponent
}: TileSizeDialogParams) => {
  const [sizeDialog, setSizeDialog] = useState<TileSizeDraft | null>(null);

  const openSizeDialog = useCallback((componentId: string) => {
    if (!onUpdateComponent || !editMode) {
      return;
    }

    const item = getLayoutForId(componentId);
    if (!item) {
      return;
    }

    const currentRect = toPixelRect(item);
    setSizeDialog({
      componentId,
      width: String(currentRect.gridWidth),
      height: String(currentRect.gridHeight)
    });
  }, [editMode, getLayoutForId, onUpdateComponent, toPixelRect]);

  const applySizeDialog = useCallback(() => {
    if (!sizeDialog) return;
    const parsedWidth = Number.parseInt(sizeDialog.width, 10);
    const parsedHeight = Number.parseInt(sizeDialog.height, 10);
    if (!Number.isFinite(parsedWidth) || parsedWidth <= 0
        || !Number.isFinite(parsedHeight) || parsedHeight <= 0) {
      return; // the button stays inert for invalid values
    }
    // The dialog shows screen pixels, but auto width is stored in reference pixels (1200px basis); convert so Apply keeps the typed value.
    const comp = container.components.find(c => c.id === sizeDialog.componentId);
    const autoWidth = comp?.properties?.autoWidth !== false;
    const widthUnits = Math.max(1, Math.round(parsedWidth / metrics.colWidth));
    const gridWidth = autoWidth
      ? Math.round(widthUnits * metrics.refColWidth)
      : snapDimension(parsedWidth);
    onUpdateComponent?.(sizeDialog.componentId, container.id, {
      gridWidth,
      gridHeight: snapDimension(parsedHeight)
    });
    setSizeDialog(null);
  }, [sizeDialog, container.id, container.components, metrics.colWidth, metrics.refColWidth, onUpdateComponent, snapDimension]);

  return { sizeDialog, setSizeDialog, openSizeDialog, applySizeDialog };
};
