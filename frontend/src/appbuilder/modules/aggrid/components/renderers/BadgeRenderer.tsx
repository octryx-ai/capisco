import React from 'react';
import { ICellRendererParams } from 'ag-grid-community';
import { ExtendedColDef } from '../../shared/types';

export const BadgeRenderer: React.FC<ICellRendererParams> = (props) => {
  const { value, colDef } = props;
  if (value === undefined || value === null) return <span>-</span>;
  
  // Get configuration from column definition
  const extendedColDef = colDef as ExtendedColDef;
  const userProvidedParams = extendedColDef?.userProvidedParams;
  const bgColor = userProvidedParams?.badgeBgColor || 'color-mix(in srgb, var(--cs-accent) 16%, var(--apb-surface))';
  const textColor = userProvidedParams?.badgeTextColor || 'color-mix(in srgb, var(--cs-accent) 70%, var(--apb-heading))';
  
  return (
    <div style={{
      display: 'inline-block',
      padding: '2px 8px',
      borderRadius: 'var(--apb-radius)',
      backgroundColor: bgColor,
      color: textColor,
      fontSize: '0.85em',
      fontWeight: 500
    }}>
      {value}
    </div>
  );
};