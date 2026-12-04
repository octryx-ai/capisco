import React from 'react';
import type { DockingHighlight } from './absoluteGridTypes';

interface DockingHighlightLayerProps {
  dockingHighlights: DockingHighlight[];
  selectionHighlights: DockingHighlight[];
}

/** Blue outlines for docked neighbours and for tiles aligned with the selection (selection wins on equal keys). */
export const DockingHighlightLayer: React.FC<DockingHighlightLayerProps> = ({ dockingHighlights, selectionHighlights }) => {
  const combined = new Map<string, DockingHighlight>();
  dockingHighlights.forEach(h => combined.set(h.key, h));
  selectionHighlights.forEach(h => combined.set(h.key, h));
  return (
    <>
      {Array.from(combined.values()).map(highlight => (
        <div
          key={highlight.key}
          style={{
            position: 'absolute',
            pointerEvents: 'none',
            left: highlight.rect.gridX,
            top: highlight.rect.gridY,
            width: highlight.rect.gridWidth,
            height: highlight.rect.gridHeight,
            borderRadius: 'var(--apb-radius)',
            border: '2px solid rgba(59, 130, 246, 0.9)',
            boxShadow: '0 0 0 4px rgba(59, 130, 246, 0.25)',
            transition: 'opacity 0.2s ease'
          }}
        />
      ))}
    </>
  );
};
