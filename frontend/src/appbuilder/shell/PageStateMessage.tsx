import React from 'react';
import { useTranslation } from 'react-i18next';
import { appUrl } from '../../basePath';

/** Who may not edit sees where readers see the page; the builder offers nothing to change. */
export const NoEditRightMessage: React.FC<{ pageId?: string }> = ({ pageId }) => {
  const { t } = useTranslation();
  return (
    <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <div className="apb-view-only" role="status">
        <strong>{t('editor.noEditRight', { defaultValue: 'No edit permission for this page.' })}</strong>
        <span>
          {t('editor.noEditRightHint', {
            defaultValue: 'The "Edit" permission is restricted to certain roles or groups. '
              + 'The page owner or an administrator can grant it under Permissions.'
          })}
        </span>
        {pageId && (
          <a className="apb-pagebar-btn apb-pagebar-btn--primary" href={appUrl(`/appbuilder/${pageId}/view`)}>
            {t('pageBar.viewPage', { defaultValue: 'View the page' })}
          </a>
        )}
      </div>
    </div>
  );
};

export const DesignLoadingMessage: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div style={{
      height: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: '16px',
      color: 'var(--apb-muted)',
    }}>
      {t('editor.loadingDesign', { defaultValue: "Loading the design..." })}
    </div>
  );
};

export const DesignErrorMessage: React.FC<{ error: string; onRetry: () => void }> = ({ error, onRetry }) => {
  const { t } = useTranslation();
  return (
    <div style={{
      height: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'column',
      fontSize: '16px',
      color: '#c02f2f',
    }}>
      <div style={{ marginBottom: '16px' }}>{error}</div>
      <button
        onClick={onRetry}
        style={{
          padding: '8px 16px',
          backgroundColor: '#3a6bbd',
          color: 'white',
          border: 'none',
          borderRadius: 'var(--apb-radius-sm)',
          cursor: 'pointer',
        }}
      >
        {t('editor.tryAgain', { defaultValue: 'Try again' })}
      </button>
    </div>
  );
};
