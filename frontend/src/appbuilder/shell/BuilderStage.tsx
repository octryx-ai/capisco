import React from 'react';
import { Canvas, CodePanel } from '../components';
import { LineageGraphPanel } from '../components/panels/LineageGraphPanel';
import type { LineageNode } from '../utils/lineageAnalyzer';
import type { EditRight } from './useEditPermission';
import { SplitStage } from './SplitStage';
import { DesignErrorMessage, DesignLoadingMessage, NoEditRightMessage } from './PageStateMessage';

/** What the canvas area shows: a permission/loading/error message, or the canvas, code, lineage or split view. */
export const BuilderStage: React.FC<{
  editRight: EditRight;
  pageId?: string;
  designReady: boolean;
  error: string | null | undefined;
  onRetry: () => void;
  mode: string;
  canvasKey: string;
  previewSimKey: number;
  focusEntityId: string | null;
  lineageFocusId: string | null;
  onInspectLineageNode: (node: LineageNode) => void;
  split: Omit<React.ComponentProps<typeof SplitStage>, 'canvasKey' | 'focusEntityId'>;
}> = (p) => {
  if (p.editRight === 'denied') {
    return <NoEditRightMessage pageId={p.pageId} />;
  }
  if (!p.designReady) {
    return <DesignLoadingMessage />;
  }
  if (p.error) {
    return <DesignErrorMessage error={p.error} onRetry={p.onRetry} />;
  }
  if (p.mode === 'code') {
    return <CodePanel focusEntityId={p.focusEntityId} />;
  }
  if (p.mode === 'lineage') {
    return <LineageGraphPanel initialFocusId={p.lineageFocusId} onInspectNode={p.onInspectLineageNode} />;
  }
  if (p.mode === 'split') {
    return <SplitStage canvasKey={p.canvasKey} focusEntityId={p.focusEntityId} {...p.split} />;
  }
  return <Canvas key={`${p.canvasKey}:${p.mode === 'preview' ? p.previewSimKey : 'edit'}`} />;
};
