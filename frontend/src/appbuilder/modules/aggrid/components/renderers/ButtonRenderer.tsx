import React from 'react';
import { ICellRendererParams } from 'ag-grid-community';

export const ButtonRenderer: React.FC<ICellRendererParams> = (props) => {
  const { value } = props;
  
  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    console.log('Button clicked for value:', value);
    // You can add more functionality here
  };
  
  return (
    <button
      onClick={handleClick}
      style={{
        padding: '2px 8px',
        color: 'var(--apb-heading)',
      backgroundColor: 'var(--apb-surface-alt)',
        border: '1px solid var(--apb-border)',
        borderRadius: 'var(--apb-radius-sm)',
        cursor: 'pointer',
        fontSize: '0.85em'
      }}
    >
      {value || 'Action'}
    </button>
  );
};