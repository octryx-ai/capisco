import { RenameFilterTabDialog } from './RenameFilterTabDialog';
import { CreateFilterTabDialog } from './CreateFilterTabDialog';
import { FilterTabSharingDialog } from './FilterTabSharingDialog';
 
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FilterTab } from '../../../types/UserSettings';
import { Edit, Trash2, Save, Plus, Share2 } from 'lucide-react';

interface SystemFilterTabsProps {
  componentId: string;
  tabs: FilterTab[];
  activeTabId: string;
  onTabChange: (tabId: string) => void;
  onCreateTab: (name: string, shared: boolean) => void;
  onRenameTab: (tabId: string, name: string) => void;
  onDeleteTab: (tabId: string) => void;
  onSaveCurrentFilters: (opts?: { shared?: boolean; access?: 'VIEW' | 'WRITE'; tenantId?: number; tenantIds?: number[] }) => void;
  onColumnSettings?: () => void;
  isDefaultTab: (tabId: string) => boolean;
  hasUnsavedChanges?: boolean;
}

export const SystemFilterTabs: React.FC<SystemFilterTabsProps> = ({
  tabs,
  activeTabId,
  onTabChange,
  onCreateTab,
  onRenameTab,
  onDeleteTab,
  onSaveCurrentFilters,
  isDefaultTab,
  hasUnsavedChanges = false
}) => {
  const { t } = useTranslation();
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [editingTabId, setEditingTabId] = useState<string>('');
  const [newTabName, setNewTabName] = useState('');
  const [shareWithTenant, setShareWithTenant] = useState<boolean>(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [tabToDelete, setTabToDelete] = useState<string>('');
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [shareConfigInitNeeded, setShareConfigInitNeeded] = useState(true);
  const [shareAccess, setShareAccess] = useState<'VIEW' | 'WRITE'>('VIEW');
  const [tenantIds, setTenantIds] = useState<number[]>([]);
  const [tenantOptions, setTenantOptions] = useState<Array<{ id: number, name: string, parentId?: number }>>([]);
  const [loadingTenants, setLoadingTenants] = useState(false);

  // Load tenants once when share dialog is opened
  const fetchTenants = async () => {
    try {
      setLoadingTenants(true);
      const backendUrl = (window as any).BACKEND_URL || (process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081');
      const token = localStorage.getItem('auth_token') || '';
      const headers: any = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
      let data: any[] = [];
      try {
        const resTree = await fetch(`${backendUrl}/api/tenants/my-tree`, { headers });
        if (resTree.ok) {
          data = await resTree.json();
        }
      } catch {}
      // Fallback: load full list if my-tree empty or failed
      if (!Array.isArray(data) || data.length === 0) {
        try {
          const resAll = await fetch(`${backendUrl}/api/tenants`, { headers });
          if (resAll.ok) {
            data = await resAll.json();
          }
        } catch {}
      }
      setTenantOptions(Array.isArray(data) ? data : []);
    } catch (e) {
      // swallow
    } finally {
      setLoadingTenants(false);
    }
  };

  const handleTabClick = (tabId: string) => {
    if (tabId !== activeTabId) {
      onTabChange(tabId);
    }
  };

  const handleCreateTab = () => {
    if (newTabName.trim()) {
      const tabName = newTabName.trim();
      setNewTabName('');
      setShowCreateDialog(false);
      onCreateTab(tabName, shareWithTenant);
      setShareWithTenant(false);
    }
  };

  const handleRenameTab = () => {
    if (newTabName.trim() && editingTabId) {
      onRenameTab(editingTabId, newTabName.trim());
      setNewTabName('');
      setEditingTabId('');
      setShowRenameDialog(false);
    }
  };

  const handleDeleteTab = (tabId: string) => {
    setTabToDelete(tabId);
    setShowDeleteConfirm(true);
  };

  const confirmDeleteTab = () => {
    if (tabToDelete) {
      onDeleteTab(tabToDelete);
      setTabToDelete('');
      setShowDeleteConfirm(false);
    }
  };

  const startRename = (tabId: string, currentName: string) => {
    setEditingTabId(tabId);
    setNewTabName(currentName);
    setShowRenameDialog(true);
  };

  const getTabDisplayName = (tab: FilterTab) => {
    if (tab.isDefault) {
      return 'Default';
    }
    return tab.name;
  };

  const getTabClassName = (tab: FilterTab) => {
    let className = 'system-filter-tab';
    
    if (tab.isActive) {
      className += ' active';
    }
    
    if (tab.isDefault || isDefaultTab(tab.id)) {
      className += ' default-tab';
    }
    
    return className;
  };

  return (
    <div style={{ width: '100%' }}>
      {/* Tab header using DynamicTabs design */}
      <div style={{ 
        display: 'flex', 
        borderBottom: `1px solid var(--apb-border)`,
        overflowX: 'auto',
        scrollbarWidth: 'thin',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div style={{ display: 'flex', flex: 1 }}>
          {tabs.map((tab) => (
            <div
              key={tab.id}
              onClick={() => handleTabClick(tab.id)}
              style={{
                padding: '8px 16px',
                borderRight: `1px solid var(--apb-border)`,
                backgroundColor: tab.isActive ? 'var(--apb-surface-alt)' : 'transparent',
                color: 'var(--apb-text)',
                borderBottom: tab.isActive ? '2px solid var(--cs-accent)' : 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                minWidth: '120px',
                position: 'relative'
              }}
              title={t('filter.tabTitle', { defaultValue: '{{name}} - {{n}} filters', name: getTabDisplayName(tab), n: tab.filters.length })}
            >
              <span style={{ 
                flex: 1, 
                whiteSpace: 'nowrap', 
                overflow: 'hidden', 
                textOverflow: 'ellipsis',
                fontSize: '14px',
                fontWeight: isDefaultTab(tab.id) ? '600' : '500',
                // Green marks the default view. Hard-wired, #047857 came to
                // 2.2:1 in dark mode; via the variable it is 7.9:1, and in
                // light mode it stays exactly the same tone.
                color: isDefaultTab(tab.id) ? 'var(--apb-success)' : 'var(--apb-text)'
              }}>
                {getTabDisplayName(tab)}
              </span>
              
              {/* No count badges on tabs (per design) */}
              
              {/* Tab Actions */}
              {!isDefaultTab(tab.id) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => startRename(tab.id, tab.name)}
                    title={t('filterTabs.rename', { defaultValue: 'Rename tab' })}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: '4px 6px',
                      borderRadius: 'var(--apb-radius-sm)',
                      cursor: 'pointer',
                      fontSize: '11px',
                      color: tab.isActive ? 'var(--apb-text)' : 'var(--apb-muted)'
                    }}
                  >
                    <Edit size={14} />
                  </button>
                  <button
                    onClick={() => handleDeleteTab(tab.id)}
                    title={t('filterTabs.delete', { defaultValue: 'Delete tab' })}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: '4px 6px',
                      borderRadius: 'var(--apb-radius-sm)',
                      cursor: 'pointer',
                      fontSize: '11px',
                      color: tab.isActive ? 'var(--apb-text)' : 'var(--apb-muted)'
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </div>
          ))}
          
          {/* Add New Tab Button */}
          <div
            onClick={() => setShowCreateDialog(true)}
            title={t('filterTabs.createNew', { defaultValue: 'Create new filter tab' })}
            style={{
              padding: '8px 12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--apb-muted)',
              fontSize: '14px'
            }}
          >
            <Plus size={14} style={{ marginRight: 6 }} /> {t('filterTabs.newTab', { defaultValue: 'New Tab' })}
          </div>
        </div>

        {/* Right side: settings and share buttons - only for custom tabs */}
        {activeTabId && !isDefaultTab(activeTabId) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 8, marginRight: 8 }}>
            {/* Shared views retain their existing explicit share action. */}
            <button
              title={t('filterTabs.sharing', { defaultValue: 'Sharing' })}
              onClick={() => { setShareConfigInitNeeded(true); setShowShareDialog(true); }}
              style={{
                display: 'inline-flex', alignItems: 'center',
                padding: 8, borderRadius: 'var(--apb-radius)',
                border: '1px solid var(--apb-border)', background: 'var(--apb-surface)', cursor: 'pointer', color: 'var(--apb-text)'
              }}
            >
              <Share2 size={16} />
            </button>
          </div>
        )}

        {/* Save Current Filters Button */}
        {hasUnsavedChanges && (
          <div style={{ marginLeft: '16px' }}>
            <button
              onClick={() => {
                // For Default tab, always create new tab (cannot overwrite Default)
                if (activeTabId === 'default' || tabs.find(t => t.id === activeTabId)?.isDefault) {
                  setShowCreateDialog(true);
                } else {
                  const current = tabs.find(t => t.id === activeTabId);
                  onSaveCurrentFilters({
                    shared: current?.shared,
                    access: (current?.sharedAccess as any) || undefined
                  });
                }
              }}
              title={t('table.saveCurrentFilters', { defaultValue: 'Save the current filters' })}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '8px 12px',
                border: '1px solid var(--cs-ok)',
                borderRadius: 'var(--apb-radius)',
                background: 'var(--cs-ok)',
                color: 'var(--cs-on-ok, #fff)',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: '500',
                boxShadow: 'var(--apb-shadow)'
              }}
            >
              <Save size={14} style={{ marginRight: 6 }} /> {t('common.save', { defaultValue: 'Save' })}
            </button>
          </div>
        )}
      </div>

      <CreateFilterTabDialog
        showCreateDialog={showCreateDialog}
        setShowCreateDialog={setShowCreateDialog}
        t={t}
        shareWithTenant={shareWithTenant}
        setShareWithTenant={setShareWithTenant}
        newTabName={newTabName}
        setNewTabName={setNewTabName}
        handleCreateTab={handleCreateTab}
      />

      <FilterTabSharingDialog
        isDefaultTab={isDefaultTab}
        activeTabId={activeTabId}
        showShareDialog={showShareDialog}
        setShowShareDialog={setShowShareDialog}
        t={t}
        tabs={tabs}
        shareConfigInitNeeded={shareConfigInitNeeded}
        setShareWithTenant={setShareWithTenant}
        setShareAccess={setShareAccess}
        setShareConfigInitNeeded={setShareConfigInitNeeded}
        fetchTenants={fetchTenants}
        setTenantIds={setTenantIds}
        shareWithTenant={shareWithTenant}
        tenantIds={tenantIds}
        loadingTenants={loadingTenants}
        tenantOptions={tenantOptions}
        shareAccess={shareAccess}
        onSaveCurrentFilters={onSaveCurrentFilters}
      />

      <RenameFilterTabDialog
        showRenameDialog={showRenameDialog}
        setShowRenameDialog={setShowRenameDialog}
        t={t}
        newTabName={newTabName}
        setNewTabName={setNewTabName}
        handleRenameTab={handleRenameTab}
      />

      {/* Delete Confirmation Dialog */}
      {showDeleteConfirm && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }} onClick={() => setShowDeleteConfirm(false)}>
          <div style={{
            // House rule: the dialog's surface follows the theme.
            background: 'var(--apb-surface)',
            color: 'var(--apb-text)',
            borderRadius: 'var(--apb-radius)',
            padding: '24px',
            minWidth: '400px',
            boxShadow: 'var(--apb-shadow-float)',
            border: `1px solid var(--apb-border)`
          }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{
              margin: '0 0 16px 0',
              fontSize: '18px',
              fontWeight: '600',
              color: 'var(--apb-heading)'
            }}>{t('filterTabs.deleteTitle', { defaultValue: 'Delete filter tab' })}</h3>
            <p style={{
              margin: '0 0 16px 0',
              color: 'var(--apb-muted)',
              lineHeight: '1.5'
            }}>{t('filterTabs.deleteConfirm', { defaultValue: 'Do you really want to delete this filter tab? This action cannot be undone.' })}</p>
            <div style={{
              display: 'flex',
              gap: '8px',
              justifyContent: 'flex-end'
            }}>
              <button onClick={() => setShowDeleteConfirm(false)} style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '8px 16px',
                borderRadius: 'var(--apb-radius)',
                fontSize: '14px',
                fontWeight: '500',
                cursor: 'pointer',
                boxShadow: 'var(--apb-shadow)',
                background: 'var(--apb-surface-sunken)',
                border: '1px solid var(--apb-border-field)',
                color: 'var(--apb-text)'
              }}>
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button onClick={confirmDeleteTab} style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '8px 16px',
                borderRadius: 'var(--apb-radius)',
                fontSize: '14px',
                fontWeight: '500',
                cursor: 'pointer',
                boxShadow: 'var(--apb-shadow)',
                background: 'var(--cs-danger)',
                border: '1px solid var(--cs-danger)',
                color: 'var(--cs-on-danger, #fff)'
              }}>
                {t('common.delete', { defaultValue: 'Delete' })}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SystemFilterTabs;
