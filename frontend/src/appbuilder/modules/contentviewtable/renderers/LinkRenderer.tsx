import { appUrl } from '../../../../basePath';
import React from 'react';
import { ExternalLink } from 'lucide-react';
import { LinkFormatting } from '../types';
import { replaceVariables } from '../contentViewTablePresentation';

interface LinkRendererProps {
  value: string;
  formatting?: LinkFormatting;
  data: any;
}

export const LinkRenderer: React.FC<LinkRendererProps> = ({ value, formatting, data }) => {
  const url = replaceVariables(value, data);
  const displayText = formatting?.text ? replaceVariables(formatting.text, data) : url;
  const target = formatting?.target || '_blank';
  const rel = formatting?.rel || 'noopener noreferrer';
  const showIcon = formatting?.icon !== false;
  
  // Check if the link is valid
  const isValidUrl = () => {
    try {
      new URL(url,window.location.origin);
      return true;
    } catch (e) {
      return false;
    }
  };
  
  // If not a valid URL, just display as text
  if (!isValidUrl()) {
    return <span>{url}</span>;
  }
  
  return (
    <a 
      href={appUrl(url)}
      target={target}
      rel={rel}
      style={{ 
        color: 'var(--apb-primary, #2f5ba8)',
        textDecoration: 'none',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px'
      }}
    >
      {displayText}
      {showIcon && (
        <ExternalLink size={14} style={{ marginLeft: '4px' }} />
      )}
    </a>
  );
};
