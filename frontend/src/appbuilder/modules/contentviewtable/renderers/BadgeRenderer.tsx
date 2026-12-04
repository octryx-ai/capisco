import React from 'react';
import { BadgeFormatting } from '../types';
import { replaceVariables } from '../contentViewTablePresentation';

interface BadgeRendererProps {
  value: string;
  formatting?: BadgeFormatting;
  data: any;
}

export const BadgeRenderer: React.FC<BadgeRendererProps> = ({ value, formatting, data }) => {
  const displayText = replaceVariables(value, data);
  const backgroundColor = formatting?.backgroundColor || '#dbe6f5';
  const textColor = formatting?.textColor || '#2f5ba8';
  
  return (
    <span 
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 'var(--apb-radius)',
        backgroundColor,
        color: textColor,
        fontSize: '0.85em',
        fontWeight: 500
      }}
    >
      {displayText}
    </span>
  );
};
