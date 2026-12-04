import React, { useState, useEffect } from 'react';
import PropertyManagement from './PropertyManagement';
import TenantList from './TenantList';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { PageHeader } from '../../ui';
import '../../ui/capisco-tables.css';

const TenantManagement = () => {
  const [activeTab, setActiveTab] = useState('tenants'); // 'tenants' or 'properties'
  const { translate } = useDynamicTranslation();

  useEffect(() => {
    document.title = translate('componentTenant.tenant.pageTitle', 'Tenant Management');
  }, [translate]);

  const renderContent = () => {
    switch (activeTab) {
      case 'properties':
        return <PropertyManagement />;
      case 'tenants':
      default:
        return <TenantList />;
    }
  };

  const tabs = [
    { id: 'tenants', label: translate('componentTenant.tenant.tab.manageTenants', 'Manage Tenants') },
    { id: 'properties', label: translate('componentTenant.tenant.tab.manageProperties', 'Manage Properties') },
  ];

  return (
    <div>
      <PageHeader
        title={translate('componentTenant.tenant.title', 'Tenant & Property Management')}
        description="Manage tenant hierarchy, inherited configuration properties, and access boundaries."
      />

      {/* Compact underline tabs */}
      <div className="admin-directory-tabs" role="tablist" aria-label={translate('common.tabs', 'Tabs')}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tenant-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls="tenant-tab-panel"
            onClick={() => setActiveTab(tab.id)}
            className="admin-directory-tab"
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div role="tabpanel" id="tenant-tab-panel" aria-labelledby={`tenant-tab-${activeTab}`}>
        {renderContent()}
      </div>
    </div>
  );
};

export default TenantManagement;
