import type { TFunction } from 'i18next';
import React from 'react';
import { FilterTab } from '../../../types/UserSettings';

interface FilterTabSharingDialogProps {
  isDefaultTab: (tabId: string) => boolean;
  activeTabId: string;
  showShareDialog: boolean;
  setShowShareDialog: React.Dispatch<React.SetStateAction<boolean>>;
  t: TFunction<'translation', undefined>;
  tabs: FilterTab[];
  shareConfigInitNeeded: boolean;
  setShareWithTenant: React.Dispatch<React.SetStateAction<boolean>>;
  setShareAccess: React.Dispatch<React.SetStateAction<'VIEW' | 'WRITE'>>;
  setShareConfigInitNeeded: React.Dispatch<React.SetStateAction<boolean>>;
  fetchTenants: () => Promise<void>;
  setTenantIds: React.Dispatch<React.SetStateAction<number[]>>;
  shareWithTenant: boolean;
  tenantIds: number[];
  loadingTenants: boolean;
  tenantOptions: { id: number; name: string; parentId?: number }[];
  shareAccess: 'VIEW' | 'WRITE';
  onSaveCurrentFilters: (opts?: { shared?: boolean; access?: 'VIEW' | 'WRITE'; tenantId?: number; tenantIds?: number[] }) => void;
}

export function FilterTabSharingDialog({
  isDefaultTab,
  activeTabId,
  showShareDialog,
  setShowShareDialog,
  t,
  tabs,
  shareConfigInitNeeded,
  setShareWithTenant,
  setShareAccess,
  setShareConfigInitNeeded,
  fetchTenants,
  setTenantIds,
  shareWithTenant,
  tenantIds,
  loadingTenants,
  tenantOptions,
  shareAccess,
  onSaveCurrentFilters
}: FilterTabSharingDialogProps) {
  return (
    <>
      {/* Share Settings Dialog */}
      {!isDefaultTab(activeTabId) && showShareDialog && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}
          onClick={() => setShowShareDialog(false)}
        >
          <div
            style={{
              background: 'var(--apb-surface)',
              color: 'var(--apb-text)',
              borderRadius: 'var(--apb-radius)',
              padding: 20,
              minWidth: 420,
              border: `1px solid var(--apb-border)`,
              boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 12px 0', fontSize: '18px', fontWeight: 600, color: 'var(--apb-heading)' }}>
              {t('filterTabs.configureSharing', { defaultValue: 'Configure sharing' })}
            </h3>
            {(() => {
              const current = tabs.find(t => t.id === activeTabId);
              const [initialShared, initialAccess] = [current?.shared ?? false, (current?.sharedAccess as any) ?? 'VIEW'];
              if (shareConfigInitNeeded) {
                setShareWithTenant(Boolean(initialShared));
                setShareAccess(initialShared ? (initialAccess as any) : 'VIEW');
                // best effort: keep tenant selection if reopened; else undefined
                setShareConfigInitNeeded(false);
                fetchTenants();
                if (current?.sharedTenants && Array.isArray(current.sharedTenants)) {
                  setTenantIds(current.sharedTenants as number[]);
                } else {
                  setTenantIds([]);
                }
              }
              return null;
            })()}
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '14px', color: 'var(--apb-text)', margin: '8px 0 12px' }}>
              <input type="checkbox" checked={shareWithTenant} onChange={e => setShareWithTenant(e.target.checked)} />
              {t('filterTabs.shareWithTenant', { defaultValue: 'Share with tenant' })}
            </label>
            <div style={{ opacity: shareWithTenant ? 1 : 0.5, pointerEvents: shareWithTenant ? 'auto' : 'none' }}>
              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: '12px', color: 'var(--apb-muted)', display: 'block', marginBottom: 6 }}>
                  {t('filterTabs.selectTenant', { defaultValue: 'Select tenant' })}
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '14px', color: 'var(--apb-text)' }}>
                    <input
                      type="checkbox"
                      checked={tenantIds.length === 0}
                      onChange={e => {
                        if (e.target.checked) setTenantIds([]);
                      }}
                    />
                    {t('filterTabs.automaticOwnTenant', { defaultValue: 'Automatic (own tenant)' })}
                  </label>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0,1fr))',
                      gap: 6,
                      maxHeight: 180,
                      overflow: 'auto',
                      border: `1px solid var(--apb-border)`,
                      padding: 8,
                      borderRadius: 'var(--apb-radius)'
                    }}
                  >
                    {loadingTenants && (
                      <div style={{ gridColumn: '1 / -1', fontSize: '12px', color: 'var(--apb-muted)' }}>
                        {t('filterTabs.loadingTenants', { defaultValue: 'Loading tenants…' })}
                      </div>
                    )}
                    {!loadingTenants && tenantOptions.length === 0 && (
                      <div style={{ gridColumn: '1 / -1', fontSize: '12px', color: 'var(--apb-muted)' }}>
                        {t('filterTabs.noTenants', { defaultValue: 'No tenants found' })}
                      </div>
                    )}
                    {tenantOptions.map(t => {
                      const checked = tenantIds.includes(t.id as number);
                      return (
                        <label key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '14px', color: 'var(--apb-text)' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={e => {
                              if (e.target.checked) setTenantIds(prev => Array.from(new Set([...prev, Number(t.id)])));
                              else setTenantIds(prev => prev.filter(id => id !== Number(t.id)));
                            }}
                          />
                          {t.name}
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '14px', color: 'var(--apb-text)' }}>
                  <input type="radio" name="shareAccess" checked={shareAccess === 'VIEW'} onChange={() => setShareAccess('VIEW')} />
                  {t('filterTabs.permRead', { defaultValue: 'Read (use only)' })}
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '14px', color: 'var(--apb-text)' }}>
                  <input type="radio" name="shareAccess" checked={shareAccess === 'WRITE'} onChange={() => setShareAccess('WRITE')} />
                  {t('filterTabs.permWrite', { defaultValue: 'Write (may modify)' })}
                </label>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                onClick={() => setShowShareDialog(false)}
                style={{
                  padding: '8px 14px',
                  borderRadius: 'var(--apb-radius)',
                  border: '1px solid var(--apb-border)',
                  background: 'var(--apb-surface-sunken)',
                  color: 'var(--apb-text)',
                  cursor: 'pointer'
                }}
              >
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button
                onClick={() => {
                  onSaveCurrentFilters({ shared: shareWithTenant, access: shareWithTenant ? shareAccess : undefined, tenantId: undefined, tenantIds });
                  setShowShareDialog(false);
                }}
                style={{
                  padding: '8px 14px',
                  borderRadius: 'var(--apb-radius)',
                  border: '1px solid var(--cs-ok)',
                  background: 'var(--cs-ok)',
                  color: 'var(--cs-on-ok, #fff)',
                  cursor: 'pointer'
                }}
              >
                {t('common.save', { defaultValue: 'Save' })}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
