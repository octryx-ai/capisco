import type { TFunc } from '../../../../utils/translateFunction';
import React, { useId } from 'react';
import { ActionButtonConfig } from '../shared/types';
import { AlertTriangle, ShieldCheck, X } from 'lucide-react';
import { resolveI18n } from '../../../utils/textResolve';

interface ActionConfirmationDialogProps {
  confirmationDialog: { show: boolean; action: ActionButtonConfig | null };
  t: TFunc;
  setConfirmationDialog: React.Dispatch<React.SetStateAction<{ show: boolean; action: ActionButtonConfig | null }>>;
  selectedRows: any[];
  processAction: (action: ActionButtonConfig) => void;
}

export function ActionConfirmationDialog({ confirmationDialog, t, setConfirmationDialog, selectedRows, processAction }: ActionConfirmationDialogProps) {
  const titleId = useId();
  return (
    <>
      {/* Confirmation Dialog */}
      {confirmationDialog.show && confirmationDialog.action && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            style={{
              backgroundColor: 'var(--apb-surface)',
              borderRadius: 'var(--apb-radius)',
              width: '100%',
              maxWidth: '400px',
              padding: '20px',
              boxShadow: 'var(--apb-shadow-float)'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '16px'
              }}
            >
              <h3 id={titleId} style={{ margin: 0, fontSize: '18px', fontWeight: 600, display: 'flex', alignItems: 'center' }}>
                <AlertTriangle size={20} style={{ marginRight: '8px', color: 'color-mix(in srgb, var(--cs-warn) 70%, var(--apb-heading))' }} />
                {t('table.confirmation', { defaultValue: 'Confirmation' })}
              </h3>
              <button
                onClick={() => setConfirmationDialog({ show: false, action: null })}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: 'var(--apb-muted)'
                }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <p>
                {resolveI18n(confirmationDialog.action.confirmationMessage, t) ||
                  t('table.confirmActionMessage', {
                    defaultValue: 'Do you really want to execute the action "{{action}}"?',
                    action: resolveI18n(confirmationDialog.action.label, t)
                  })}
              </p>
              <p style={{ fontSize: '14px', color: 'var(--apb-muted)' }}>
                {t('table.actionAffectsRows', { defaultValue: 'This action affects {{num}} selected row(s).', num: selectedRows.length })}
              </p>
              {confirmationDialog.action.requiresApproval && (
                <p
                  style={{
                    fontSize: '14px',
                    color: 'color-mix(in srgb, var(--cs-warn) 70%, var(--apb-heading))',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <ShieldCheck size={16} />
                  {t('table.fourEyesNotice', {
                    defaultValue: 'Four-eyes principle: the action is submitted for approval and only executed after confirmation by a second user{{role}}.',
                    role: confirmationDialog.action.approverRole
                      ? t('table.fourEyesNoticeRole', { defaultValue: ' (role {{name}})', name: confirmationDialog.action.approverRole })
                      : ''
                  })}
                </p>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                onClick={() => setConfirmationDialog({ show: false, action: null })}
                style={{
                  padding: '8px 16px',
                  backgroundColor: 'var(--apb-surface-alt)',
                  color: 'var(--apb-text)',
                  border: '1px solid var(--apb-border-field)',
                  borderRadius: 'var(--apb-radius-sm)',
                  cursor: 'pointer',
                  fontSize: '14px'
                }}
              >
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button
                onClick={() => processAction(confirmationDialog.action!)}
                style={{
                  padding: '8px 16px',
                  backgroundColor: 'var(--cs-danger)',
                  color: 'var(--cs-on-danger, #fff)',
                  border: 'none',
                  borderRadius: 'var(--apb-radius-sm)',
                  cursor: 'pointer',
                  fontSize: '14px'
                }}
              >
                {t('common.confirm', { defaultValue: 'Confirm' })}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
