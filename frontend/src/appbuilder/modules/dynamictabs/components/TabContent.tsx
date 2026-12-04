import React from 'react';
import { useTranslation } from 'react-i18next';
import type { Tab } from './DynamicTabsComponent';

// Helper component to render tab content - simplified for cleaner UI
const TabContent: React.FC<{tab: Tab, dataSource: string | undefined}> = ({ tab, dataSource }) => {
  const { t } = useTranslation();
  if (!dataSource) {
    return (
      <div style={{ padding: '16px', color: 'var(--apb-muted, #656c7a)' }}>
        {t('props.dynamictabs.noDataSource', { defaultValue: 'No data source configured.' })}
      </div>
    );
  }
  
  if (tab.loading) {
    return (
      <div style={{ padding: '16px', color: 'var(--apb-muted, #656c7a)' }}>
        {t('props.dynamictabs.loadingData', { defaultValue: 'Loading data...' })}
      </div>
    );
  }
  
  if (tab.error) {
    return (
      <div style={{ 
        padding: '16px', 
        color: 'var(--cs-danger-ink)',
        backgroundColor: 'var(--cs-danger-soft)',
        borderRadius: 'var(--apb-radius-sm)'
      }}>
        {t('props.dynamictabs.errorLabel', { defaultValue: 'Error: {{reason}}', reason: tab.error })}
      </div>
    );
  }
  
  if (!tab.data) {
    return (
      <div style={{ padding: '16px', color: 'var(--apb-muted, #656c7a)' }}>
        {t('props.dynamictabs.noData', { defaultValue: 'No data available.' })}
      </div>
    );
  }
  
  // Don't render any indicator UI - ContentViewTable components should handle display
  return <div style={{ padding: '0' }}></div>;
};

export { TabContent };
