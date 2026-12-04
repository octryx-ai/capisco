import React from 'react';
import { ICellRendererParams } from 'ag-grid-community';
import { Check } from 'lucide-react';

export const CheckboxRenderer: React.FC<ICellRendererParams> = (props: ICellRendererParams): JSX.Element => {
  const { data } = props;
  return (
    <button 
      onClick={() => console.log('Checkbox clicked', data)}
      style={{
        padding: '4px',
        borderRadius: '50%',
        backgroundColor: data.checked ? 'color-mix(in srgb, var(--cs-ok) 12%, var(--apb-surface))' : 'var(--apb-surface-alt)',
        color: data.checked ? 'color-mix(in srgb, var(--cs-ok) 70%, var(--apb-heading))' : 'var(--apb-placeholder)',
        border: 'none',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <Check size={16} />
    </button>
  );
};