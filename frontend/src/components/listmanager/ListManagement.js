import React, { useState, useEffect, useRef } from 'react';
import { useOutletContext } from 'react-router-dom';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import ListDefinitionManager from './ListDefinitionManager';
import ListEntryManager from './ListEntryManager';
import { listManagementService } from '../../services/listManagementService';

const ListManagement = () => {
  const outletContext = useOutletContext() || {};
  const { setActiveMenu } = outletContext;
  const { translate } = useDynamicTranslation();

  const [currentTenantId, setCurrentTenantId] = useState(undefined);
  const [selectedListDefinition, setSelectedListDefinition] = useState(null);
  const [error, setError] = useState('');

  const [isAdmin] = useState(true);
  const [tenants, setTenants] = useState([]);
  const [selectedTenant, setSelectedTenant] = useState(null);
  const [tenantSearchTerm, setTenantSearchTerm] = useState('');
  const [showTenantDropdown, setShowTenantDropdown] = useState(false);
  const tenantsLoadedRef = useRef(false);

  useEffect(() => {
    if (setActiveMenu) {
      setActiveMenu('list-management');
    }
    if (isAdmin && !tenantsLoadedRef.current) {
      tenantsLoadedRef.current = true;
      loadTenants();
    } else if (!isAdmin && currentTenantId === undefined) {
      setCurrentTenantId(1);
    }
  }, [setActiveMenu, isAdmin]);

  const loadTenants = async () => {
    try {
      const tenantsData = await listManagementService.getAllTenants();
      setTenants(tenantsData);
      if (tenantsData.length > 0) {
        setSelectedTenant(tenantsData[0]);
        setCurrentTenantId(tenantsData[0].id);
        setTenantSearchTerm(tenantsData[0].name);
      } else {
        setCurrentTenantId(null);
      }
    } catch (err) {
      console.error('Failed to load tenants:', err);
      setError('Failed to load tenants: ' + err.message);
      setCurrentTenantId(null);
    }
  };

  const handleTenantChange = tenant => {
    setSelectedTenant(tenant);
    setCurrentTenantId(tenant ? tenant.id : null);
    setTenantSearchTerm(tenant ? tenant.name : '');
    setShowTenantDropdown(false);
  };

  const handleTenantSearch = e => {
    setTenantSearchTerm(e.target.value);
    setShowTenantDropdown(true);
  };

  const filteredTenants = tenants.filter(
    tenant => tenant.displayName.toLowerCase().includes(tenantSearchTerm.toLowerCase()) || tenant.name.toLowerCase().includes(tenantSearchTerm.toLowerCase())
  );

  /*
   * The definitions table is the start. Opening a list (its row or the eye)
   * shows that list's entries in place, with "Lists › <name>" as the way
   * back - there is no second tab that sits disabled until something was
   * chosen, which only left people wondering why they could not click it.
   */
  const handleListDefinitionSelect = listDefinition => {
    setSelectedListDefinition(listDefinition);
    setError('');
  };

  const handleBackToDefinitions = () => {
    setSelectedListDefinition(null);
    setError('');
  };

  // The admin tenant selector rides in the header of whichever view is shown.
  const tenantSelector = isAdmin ? (
    <div className="relative" style={{ width: '200px' }}>
      <input
        type="text"
        value={tenantSearchTerm}
        onChange={handleTenantSearch}
        onFocus={() => setShowTenantDropdown(true)}
        onBlur={() => setTimeout(() => setShowTenantDropdown(false), 150)}
        placeholder={translate('lists.allTenants', 'All tenants')}
        className="input input-sm w-full"
        aria-label="Tenant"
        title="Tenant"
      />
      {showTenantDropdown && (
        <div
          className="absolute right-0 z-50 w-full mt-1 rounded border max-h-60 overflow-y-auto"
          style={{ background: 'var(--apb-surface)', borderColor: 'var(--apb-border)' }}
        >
          <div
            className="px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer border-b text-xs font-medium text-blue-600 dark:text-blue-400"
            style={{ borderColor: 'var(--apb-border)' }}
            onMouseDown={() => handleTenantChange(null)}
          >
            {translate('lists.allTenants', 'All tenants')}
          </div>
          {filteredTenants.map(tenant => (
            <div
              key={tenant.id}
              className="px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer text-xs text-gray-900 dark:text-gray-100"
              onMouseDown={() => handleTenantChange(tenant)}
            >
              <span className={tenant.level > 0 ? 'text-gray-500 dark:text-gray-400' : 'font-medium'} style={{ paddingLeft: `${tenant.level * 12}px` }}>
                {tenant.displayName}
              </span>
            </div>
          ))}
          {filteredTenants.length === 0 && tenantSearchTerm && <div className="px-3 py-2 text-gray-500 dark:text-gray-400 text-xs">No tenants found</div>}
        </div>
      )}
    </div>
  ) : null;

  const errorBanner = error && (
    <div
      className="rounded border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-3 mb-3 text-sm text-red-800 dark:text-red-300 flex items-center
      justify-between"
    >
      <span>{error}</span>
      <button onClick={() => setError('')} className="btn-icon-danger">
        ×
      </button>
    </div>
  );

  return (
    <div>
      {selectedListDefinition ? (
        <ListEntryManager
          listDefinition={selectedListDefinition}
          tenantId={currentTenantId}
          onBack={handleBackToDefinitions}
          onError={setError}
          headerExtras={tenantSelector}
          notice={errorBanner}
        />
      ) : (
        <ListDefinitionManager
          tenantId={currentTenantId}
          selectedTenant={selectedTenant}
          isAdmin={isAdmin}
          onListSelect={handleListDefinitionSelect}
          onError={setError}
          headerExtras={tenantSelector}
          notice={errorBanner}
        />
      )}
    </div>
  );
};

export default ListManagement;
