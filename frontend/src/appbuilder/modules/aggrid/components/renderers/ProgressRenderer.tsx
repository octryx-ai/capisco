import React from 'react';
import { ICellRendererParams } from 'ag-grid-community';
import { ExtendedColDef } from '../../shared/types';
import { clamp, interpolateColor } from './utils/cellColorScale';

export const ProgressRenderer: React.FC<ICellRendererParams> = (props) => {
  const { value, colDef } = props;
  if (value === undefined || value === null) {
    return <span>-</span>;
  }

  const numericValue = typeof value === 'number' ? value : parseFloat(value);
  if (!Number.isFinite(numericValue)) {
    return <span>{value}</span>;
  }

  // Get configuration from column definition
  const extendedColDef = colDef as ExtendedColDef;
  const userProvidedParams = extendedColDef?.userProvidedParams || {};
  const startColor = userProvidedParams.progressStartColor || '#1c7a52';
  const endColor = userProvidedParams.progressEndColor || '#c02f2f';
  const min = Number.isFinite(userProvidedParams.progressMin)
    ? userProvidedParams.progressMin
    : 0;
  const max = Number.isFinite(userProvidedParams.progressMax)
    ? userProvidedParams.progressMax
    : 100;

  const clampedValue = clamp(numericValue, min, max);
  const range = max - min === 0 ? 1 : max - min;
  const progressRatio = (clampedValue - min) / range;
  const percentWidth = progressRatio * 100;
  const barColor = interpolateColor(startColor, endColor, progressRatio);

  return (
    <div style={{ width: '100%', display: 'flex', alignItems: 'center' }}>
      <div
        style={{
          width: '100%',
          height: '12px',
          color: 'var(--apb-heading)',
      backgroundColor: 'var(--apb-surface-alt)',
          borderRadius: 'var(--apb-radius)',
          overflow: 'hidden',
          marginRight: '8px'
        }}
      >
        <div
          style={{
            width: `${percentWidth}%`,
            height: '100%',
            backgroundColor: barColor,
            borderRadius: 'var(--apb-radius)'
          }}
        />
      </div>
      <span style={{ fontSize: '0.8em', whiteSpace: 'nowrap' }}>
        {numericValue.toFixed(1)}%
      </span>
    </div>
  );
};
