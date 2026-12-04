import React from 'react';
import { useTranslation } from 'react-i18next';

/** Viewer notice for a page without any containers. */
export const EmptyAppNotice: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div style={{
      padding: '40px',
      textAlign: 'center',
      color: 'var(--apb-muted, #656c7a)',
      backgroundColor: 'var(--apb-surface-sunken, #f9fafb)',
      borderRadius: 'var(--apb-radius)',
      boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
    }}>
      <h3 style={{ fontSize: '18px', marginBottom: '8px' }}>{t('editor.emptyApp', { defaultValue: 'Empty application' })}</h3>
      <p style={{ fontSize: '14px' }}>{t('editor.emptyAppHint', { defaultValue: 'This app has no content yet. Return to the editor to add components.' })}</p>
    </div>
  );
};
