import type { TFunction } from 'i18next';
import React from 'react';

interface CreateFilterTabDialogProps {
  showCreateDialog: boolean;
  setShowCreateDialog: React.Dispatch<React.SetStateAction<boolean>>;
  t: TFunction<"translation", undefined>;
  shareWithTenant: boolean;
  setShareWithTenant: React.Dispatch<React.SetStateAction<boolean>>;
  newTabName: string;
  setNewTabName: React.Dispatch<React.SetStateAction<string>>;
  handleCreateTab: () => void;
}

export function CreateFilterTabDialog({
  showCreateDialog,
  setShowCreateDialog,
  t,
  shareWithTenant,
  setShareWithTenant,
  newTabName,
  setNewTabName,
  handleCreateTab,
}: CreateFilterTabDialogProps) {
  return (
    <>
      {/* Create Tab Dialog */}
      {showCreateDialog && (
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
        }} onClick={() => setShowCreateDialog(false)}>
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
            }}>{t('filterTabs.createNew', { defaultValue: 'Create new filter tab' })}</h3>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '14px', color: 'var(--apb-text)', marginBottom: 12 }}>
              <input type="checkbox" checked={shareWithTenant} onChange={(e) => setShareWithTenant(e.target.checked)} />
              {t('filterTabs.shareWithTenant', { defaultValue: 'Share with tenant' })}
            </label>
            <input
              type="text"
              value={newTabName}
              onChange={(e) => setNewTabName(e.target.value.slice(0, 50))}
              placeholder={t('filterTabs.enterName', { defaultValue: 'Enter tab name…' })}
              style={{
                width: '100%',
                padding: '8px 12px',
                border: '1px solid var(--apb-border-field)',
                borderRadius: 'var(--apb-radius)',
                fontSize: '14px',
                marginBottom: '16px',
                background: 'var(--apb-surface)',
                color: 'var(--apb-heading)',
                outline: 'none'
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateTab();
                if (e.key === 'Escape') setShowCreateDialog(false);
              }}
              autoFocus
              maxLength={50}
            />
            <div style={{
              display: 'flex',
              gap: '8px',
              justifyContent: 'flex-end'
            }}>
              <button onClick={() => setShowCreateDialog(false)} style={{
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
              <button 
                onClick={handleCreateTab} 
                disabled={!newTabName.trim()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '8px 16px',
                  borderRadius: 'var(--apb-radius)',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: newTabName.trim() ? 'pointer' : 'not-allowed',
                  boxShadow: 'var(--apb-shadow)',
                  background: newTabName.trim() ? 'var(--cs-accent)' : 'var(--apb-placeholder)',
                  border: newTabName.trim() ? '1px solid var(--cs-accent)' : '1px solid var(--apb-placeholder)',
                  color: newTabName.trim() ? 'var(--cs-on-accent, #fff)' : '#fff',
                  opacity: newTabName.trim() ? 1 : 0.6
                }}
              >
                {t('common.create', { defaultValue: 'Create' })}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
