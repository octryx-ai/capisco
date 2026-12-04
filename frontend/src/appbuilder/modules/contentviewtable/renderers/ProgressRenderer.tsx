import React from 'react';
import { ProgressFormatting } from '../types';
import { replaceVariables, calculateColorFromRange } from '../contentViewTablePresentation';

interface ProgressRendererProps {
  value: string;
  formatting?: ProgressFormatting;
  data: any;
}

export const ProgressRenderer: React.FC<ProgressRendererProps> = ({ value, formatting, data }) => {
  const replacedValue = replaceVariables(value, data);
  const numValue = parseFloat(replacedValue);
  
  if (isNaN(numValue)) {
    return <span>{replacedValue}</span>;
  }
  
  const min = formatting?.min || 0;
  const max = formatting?.max || 100;
  const showValue = formatting?.showValue !== false;
  const startColor = formatting?.startColor || '#1c7a52';
  const endColor = formatting?.endColor || '#c02f2f';
  
  // Calculate percentage within the min-max range
  const percent = Math.min(Math.max(0, ((numValue - min) / (max - min)) * 100), 100);
  
  // Calculate color based on the value
  const color = calculateColorFromRange(
    numValue,
    min,
    max,
    startColor,
    endColor
  );
  
  return (
    <div style={{ width: '100%', minWidth: '80px', display: 'flex', alignItems: 'center' }}>
      <div style={{ 
        width: '100%', 
        height: '12px', 
        color: 'var(--apb-heading, #16181d)',
      backgroundColor: 'var(--apb-surface-alt, #f3f4f6)',
        borderRadius: 'var(--apb-radius)',
        overflow: 'hidden',
        marginRight: '8px'
      }}>
        <div style={{
          width: `${percent}%`,
          height: '100%',
          backgroundColor: color,
          borderRadius: 'var(--apb-radius)'
        }} />
      </div>
      {showValue && (
        <span style={{ fontSize: '0.8em', whiteSpace: 'nowrap' }}>
          {formatting?.display === 'value' ? `${numValue} / ${max}` : `${numValue.toFixed(1)}%`}
        </span>
      )}
    </div>
  );
};
