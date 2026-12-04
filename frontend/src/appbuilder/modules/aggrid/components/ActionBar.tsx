import { ActionConfirmationDialog } from './ActionConfirmationDialog';
import React, { useState, useEffect } from 'react';
import MappingListService from '../../../services/MappingListService';
import { useTranslation } from 'react-i18next';
import { ActionButtonConfig } from '../shared/types';
import { ShieldCheck } from 'lucide-react';
import { getCurrentUserRoles, isVisibleForRoles, resolveI18n } from '../../../utils/textResolve';
import { AppIcon } from '../../../utils/AppIcon';
import { getBackendUrl, getAuthHeaders } from '../../../utils/backend';
import { useDarkMode } from '../../../utils/surface';
import { readableTextColor } from '../../contentviewtable/contentViewTablePresentation';
import { serverError } from '../../../utils/serverError';

import { ActionRequestDialog, type ActionRequestState } from './ActionRequestDialog';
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
  /** Missing required entries - inside the dialog itself, not beside it. */
  const [dialogError, setDialogError] = useState<string | null>(null);

  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(null), 4000);
    return () => clearTimeout(t);
  }, [hint]);

  const [requestDialog, setRequestDialog] = useState<ActionRequestState>({ show: false, action: null, fields: [], values: {} });

  /**
   * Selection values that come from a maintained mapping list. The key is the list name, the value its
   * entries.
   */
  const [listValues, setListValues] = useState<Record<string, Array<{ value: string; label: string }>>>({});

  useEffect(() => {
    const requiredLists = Array.from(
      new Set((requestDialog?.fields || []).map((f: any) => f?.mappingList).filter((n: any) => typeof n === 'string' && n && !listValues[n]))
    );
    if (requiredLists.length === 0) return;
    let aborted = false;
    (async () => {
      try {
        const allEntries = await MappingListService.getAllMappingLists();
        if (aborted) return;
        const fresh: Record<string, Array<{ value: string; label: string }>> = {};
        for (const name of requiredLists) {
          const list = allEntries.find((l: any) => l.name === name);
          fresh[name as string] = (list?.items || [])
            .filter((i: any) => i.isActive !== false)
            .map((i: any) => ({
              value: String(i.sourceValue),
              label: String(i.displayValue || i.textValue || i.sourceValue)
            }));
        }
        setListValues(prev => ({ ...prev, ...fresh }));
      } catch (e) {
        // Without the list the field stays empty - better than an invented choice.
      }
    })();
    return () => {
      aborted = true;
    };
  }, [requestDialog, listValues]);

  // Role-based visibility
  const userRoles = getCurrentUserRoles();
  const visibleButtons = actionButtons.filter(a => isVisibleForRoles(a.visibleRoles, userRoles));

  if (visibleButtons.length === 0) {
    return null;
  }

  const handleActionClick = (action: ActionButtonConfig) => {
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

    // Request dialog (input before execution)? A centrally maintained dialog
    // from the dialog management takes precedence; the field list on the
    // button only remains for pages that were already built.
    if (action.requestDialogId) {
      openManagedDialog(action);
      return;
    }
    if (action.requestFields) {
      try {
        const fields = JSON.parse(action.requestFields);
        if (Array.isArray(fields) && fields.length > 0) {
          const initial: Record<string, string> = {};
          // Defaults: otherwise a select without a preselection displays the
          // first entry but sends an empty value.
          fields.forEach((f: any) => {
            initial[f.name] =
              f.default ?? (f.type === 'select' && Array.isArray(f.options) && f.options.length > 0 ? (f.options[0].value ?? f.options[0]) : '');
          });
          setRequestDialog({ show: true, action, fields, values: initial });
          return;
        }
      } catch (e) {
        // invalid requestFields JSON -> ignore, continue normally
      }
    }

    // Confirmation required?
    if (action.confirmationRequired) {
      setConfirmationDialog({ show: true, action });
      return;
    }

    // Process action directly if no confirmation needed
    processAction(action);
  };

  /** Load and open a managed dialog. The fields come from the dialog management, not from the button. */
  const openManagedDialog = async (action: ActionButtonConfig) => {
    try {
      const resp = await fetch(`${getBackendUrl()}/api/appbuilder/dialogs/${action.requestDialogId}`, {
        headers: getAuthHeaders(true),
        credentials: 'include'
      });
      if (!resp.ok) throw await serverError(resp);
      const definition = await resp.json();
      const fields = definition.fieldsJson ? JSON.parse(definition.fieldsJson) : [];
      if (!Array.isArray(fields) || fields.length === 0) {
        throw new Error('the dialog has no fields');
      }
      const initial: Record<string, string> = {};
      fields.forEach((f: any) => {
        initial[f.name] = f.default ?? (f.type === 'select' && Array.isArray(f.options) && f.options.length > 0 ? (f.options[0].value ?? f.options[0]) : '');
      });
      setRequestDialog({ show: true, action, fields, values: initial, title: definition.title });
    } catch (e) {
      setHint(
        t('table.dialogNotLoaded', {
          defaultValue: 'The dialog for this button could not be loaded: {{reason}}',
          reason: e instanceof Error ? e.message : String(e)
        })
      );
    }
  };

  const submitRequestDialog = () => {
    const action = requestDialog.action;
    if (!action) return;
    // Enforce required fields. A required field that is not checked is not a
    // requirement but a promise nobody keeps - the workflow would then run
    // with an empty value.
    const missingItems = requestDialog.fields
      .filter(f => f.mandatory && !String(requestDialog.values[f.name] ?? '').trim())
      .map(f => resolveI18n(f.label, t) || f.name);
    if (missingItems.length > 0) {
      setDialogError(
        t('table.fieldsRequired', {
          defaultValue: 'Please fill in: {{fields}}',
          fields: missingItems.join(', ')
        })
      );
      return;
    }
    setDialogError(null);
    // Expose input values globally (substituteVars ${input.x})
    (window as any).appBuilderActionInputs = { ...requestDialog.values };
    setRequestDialog({ show: false, action: null, fields: [], values: {} });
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

      {requestDialog.show && requestDialog.action && (
        <ActionRequestDialog
          t={t}
          requestDialog={requestDialog}
          setRequestDialog={setRequestDialog}
          dialogError={dialogError}
          setDialogError={setDialogError}
          listValues={listValues}
          submitRequestDialog={submitRequestDialog}
        />
      )}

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
