import { ActionConfirmationDialog } from './ActionConfirmationDialog';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButtonConfig } from '../shared/types';
import { ShieldCheck } from 'lucide-react';
import { getCurrentUserRoles, isVisibleForRoles, resolveI18n } from '../../../utils/textResolve';
import { AppIcon } from '../../../utils/AppIcon';
import { useDarkMode } from '../../../utils/surface';
import { readableTextColor } from '../../contentviewtable/contentViewTablePresentation';

import { useActionRequestDialog } from './useActionRequestDialog';
interface ActionBarProps {
  actionButtons: ActionButtonConfig[];
  selectedRows: any[];
  onActionClick: (action: ActionButtonConfig, selectedData: any) => void;
  /** Pending approval requests per button id (the four-eyes state on the button). */
  pendingApprovals?: Record<string, number>;
}

/**
 * Appearance of an action button. The default is transparent: only a discreet border and the normal text
 * colour.
 */
const buttonStyle = (action: { disabled?: boolean; bgColor?: string; textColor?: string }, dark: boolean): React.CSSProperties => {
  const background = (action.bgColor || '').trim().toLowerCase();
  const isTransparent = !background || background === 'transparent' || background === 'none';

  /*
   * The house button, not a fourth one. This bar drew 13px text on a 4px radius while every button around
   * it - toolbar, dialog, row - was 14px on 6px.
   */
  if (action.disabled) {
    return {
      backgroundColor: 'transparent',
      color: 'var(--apb-placeholder)',
      border: '1px solid var(--apb-border)',
      borderRadius: 'var(--apb-radius-sm)',
      cursor: 'not-allowed',
      fontSize: '12px',
      fontWeight: 500
    };
  }
  if (isTransparent) {
    return {
      backgroundColor: dark ? 'transparent' : 'var(--apb-surface)',
      color: action.textColor || 'var(--apb-text)',
      border: '1px solid var(--apb-border-field)',
      borderRadius: 'var(--apb-radius-sm)',
      cursor: 'pointer',
      fontSize: '12px',
      fontWeight: 500
    };
  }
  return {
    backgroundColor: action.bgColor,
    color: action.textColor || readableTextColor(action.bgColor as string),
    border: '1px solid transparent',
    borderRadius: 'var(--apb-radius-sm)',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 500
  };
};

export const ActionBar: React.FC<ActionBarProps> = ({ actionButtons, selectedRows, onActionClick, pendingApprovals = {} }) => {
  const dark = useDarkMode();
  const { t } = useTranslation();
  const [confirmationDialog, setConfirmationDialog] = useState<{
    show: boolean;
    action: ActionButtonConfig | null;
  }>({ show: false, action: null });
  // Notice inside the page instead of window.alert
  const [hint, setHint] = useState<string | null>(null);
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(null), 4000);
    return () => clearTimeout(t);
  }, [hint]);

  const requestDialog = useActionRequestDialog(t);

  // Role-based visibility
  const userRoles = getCurrentUserRoles();
  const visibleButtons = actionButtons.filter(a => isVisibleForRoles(a.visibleRoles, userRoles));

  if (visibleButtons.length === 0) {
    return null;
  }

  const handleActionClick = async (action: ActionButtonConfig) => {
    // Verify selection requirements
    const hasSelection = selectedRows.length > 0;
    const isValidSelection = !action.requiresSelection || (hasSelection && (action.multiSelectAllowed || selectedRows.length === 1));

    if (!isValidSelection) {
      // No window.alert: embedded browsers suppress it, so the click would
      // appear to do nothing. The notice belongs inside the page.
      setHint(
        !hasSelection
          ? t('table.selectAtLeastOneRow', { defaultValue: 'Please select at least one row.' })
          : t('table.singleRowOnly', { defaultValue: 'This button only supports selecting a single row.' })
      );
      return;
    }

    // Request dialog (input before execution): a managed dialog wins over the button's own field list.
    let inputs: Record<string, string> | null | undefined;
    try {
      inputs = await requestDialog.ask(action);
    } catch (e) {
      setHint(
        t('table.dialogNotLoaded', {
          defaultValue: 'The dialog for this button could not be loaded: {{reason}}',
          reason: e instanceof Error ? e.message : String(e)
        })
      );
      return;
    }
    if (inputs === null) return;
    // Expose input values globally (substituteVars ${input.x})
    if (inputs) (window as any).appBuilderActionInputs = inputs;

    if (action.confirmationRequired) {
      setConfirmationDialog({ show: true, action });
      return;
    }
    processAction(action);
  };

  const processAction = (action: ActionButtonConfig) => {
    // Prepare the data
    let selectedData;

    if (action.multiSelectAllowed) {
      // For multi-select, provide array of all selected rows
      selectedData = [...selectedRows];
    } else {
      // For single-select, provide just the first selected row
      selectedData = selectedRows[0];
    }

    // Call parent handler
    onActionClick(action, selectedData);

    // Clear confirmation dialog if it's open
    if (confirmationDialog.show) {
      setConfirmationDialog({ show: false, action: null });
    }
  };

  return (
    <>
      <div
        style={{
          color: 'var(--apb-heading)',
          backgroundColor: 'var(--apb-surface-sunken)',
          borderLeft: '1px solid var(--apb-border)',
          borderRight: '1px solid var(--apb-border)',
          borderBottom: '1px solid var(--apb-border)',
          padding: '4px 12px',
          minHeight: '34px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '6px'
        }}
      >
        <div
          style={{
            color: 'var(--apb-muted)',
            fontWeight: 600,
            fontSize: '11px',
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            marginRight: '4px'
          }}
        >
          {t('table.actions', { defaultValue: 'Actions:' })}
        </div>

        {visibleButtons.map(action => (
          <button
            key={action.id}
            onClick={() => handleActionClick(action)}
            disabled={action.disabled}
            title={
              action.disabled
                ? resolveI18n(action.disabledReason, t) || t('table.actionNotAvailable', { defaultValue: 'This action is not available here' })
                : action.requiresApproval
                  ? `${t('table.fourEyesAction', { defaultValue: 'Four-eyes action' })}${action.approverRole ? t('table.fourEyesApproverRole', { defaultValue: ' - approval by role {{role}}', role: action.approverRole }) : ''}`
                  : undefined
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              height: '26px',
              padding: '0 9px',
              // Without a colour set, the button stays transparent and carries only a discreet border. Ten
              // coloured surfaces side by side all shout equally loudly - then the colour no longer carries
              // any meaning.
              ...buttonStyle(action, dark)
            }}
          >
            {action.requiresApproval && <ShieldCheck size={13} />}
            {action.icon && (
              // Disabled: keep the colour but dim it - the icon stays
              // recognisable and the state stays visible.
              <span style={{ display: 'inline-flex', opacity: action.disabled ? 0.45 : 1 }}>
                <AppIcon icon={action.icon} size={13} color={action.iconColor || undefined} />
              </span>
            )}
            {resolveI18n(action.label, t)}
            {(pendingApprovals[action.id] || 0) > 0 && (
              <span
                title={t('table.pendingApprovals', { defaultValue: '{{num}} request(s) awaiting approval', num: pendingApprovals[action.id] })}
                style={{
                  backgroundColor: 'rgba(255,255,255,0.9)',
                  color: readableTextColor('rgba(255,255,255,0.9)'),
                  borderRadius: 'var(--apb-radius-sm)',
                  padding: '0 5px',
                  fontSize: '11px',
                  fontWeight: 700,
                  lineHeight: '16px'
                }}
              >
                {pendingApprovals[action.id]}
              </span>
            )}
          </button>
        ))}

        {selectedRows.length > 0 && (
          <div
            style={{
              marginLeft: 'auto',
              fontSize: '11px',
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: 'var(--apb-radius-sm)',
              backgroundColor: 'var(--cs-accent-soft)',
              color: 'var(--cs-accent)'
            }}
          >
            {t('table.rowsSelected', { defaultValue: '{{num}} row(s) selected', num: selectedRows.length })}
          </div>
        )}
      </div>

      {/* Request dialog: input before execution */}
      {hint && (
        <div
          role="status"
          style={{
            marginTop: '6px',
            padding: '6px 10px',
            borderRadius: 'var(--apb-radius-sm)',
            background: 'color-mix(in srgb, var(--cs-warn) 10%, var(--apb-surface))',
            border: '1px solid color-mix(in srgb, var(--cs-warn) 38%, var(--apb-surface))',
            color: 'color-mix(in srgb, var(--cs-warn) 70%, var(--apb-heading))',
            fontSize: '14px'
          }}
        >
          {hint}
        </div>
      )}

      {requestDialog.dialog}

      <ActionConfirmationDialog
        confirmationDialog={confirmationDialog}
        t={t}
        setConfirmationDialog={setConfirmationDialog}
        selectedRows={selectedRows}
        processAction={processAction}
      />
    </>
  );
};
