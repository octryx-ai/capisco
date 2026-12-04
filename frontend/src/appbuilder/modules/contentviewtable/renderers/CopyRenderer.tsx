import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy } from 'lucide-react';
import { showNotification } from '../../../utils/notification';

interface CopyRendererProps {
  value: string;
  buttonText?: string;
}

export const CopyRenderer: React.FC<CopyRendererProps> = ({ value, buttonText }) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  
  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    showNotification(t('widget.valueCopied', { defaultValue: 'Value copied.' }), 'success');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  
  return (
    <button
      onClick={handleCopy}
      style={{
        color: 'var(--apb-text, #4a5058)', background: 'none',
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius-sm)',
        padding: '2px 6px',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '12px'
      }}
    >
      <Copy size={12} />
      {copied ? t('copied', { defaultValue: 'Copied' }) : (buttonText || null)}
    </button>
  );
};