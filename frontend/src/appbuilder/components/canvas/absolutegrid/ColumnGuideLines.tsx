import React from 'react';
import type { ColumnGeometry } from './absoluteGridTypes';

interface ColumnGuideLinesProps {
  geometry: ColumnGeometry;
  colWidth: number;
}

/** Column mode: dashed guide lines at the column boundaries so the columns are visible in the editor. */
export const ColumnGuideLines: React.FC<ColumnGuideLinesProps> = ({ geometry, colWidth }) => (
  <>
    {geometry.starts.slice(1).map((start, i) => (
      <div
        key={`column-guide-${i}`}
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: `${start * colWidth}px`,
          width: 0,
          borderLeft: '1px dashed rgba(59, 130, 246, 0.45)',
          pointerEvents: 'none',
          zIndex: 5
        }}
      />
    ))}
  </>
);
