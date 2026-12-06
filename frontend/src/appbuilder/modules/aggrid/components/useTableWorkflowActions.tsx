import type { TFunc } from '../../../../utils/translateFunction';
import { PAGE_HEADER, pageRunHeaders } from '../../../../services/pageRunHeaders';
import type { ContainerComponent } from '../../../types/component';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { WorkflowResultDialog } from './WorkflowResultDialog';
import { internalPageLink } from '../../../utils/pageLink';
import { ActionButtonConfig } from '../shared/types';
import { getBackendUrl, getAuthHeaders } from '../../../utils/backend';
import { substituteVars, resolveI18n, getPageParams } from '../../../utils/textResolve';
import { pausedRunText } from '../../../utils/workflowPause';
import { fixedWorkflowValues } from './workflowActionInput';
import { responseMessage } from './workflowResponseView';

interface UseTableWorkflowActionsOptions {
  component: ContainerComponent;
  t: TFunc;
  resolvedPageId: any;
}

export function useTableWorkflowActions({ component, t, resolvedPageId }: UseTableWorkflowActionsOptions) {
  // Add state for workflow result dialog
  const [workflowResult, setWorkflowResult] = useState<React.ComponentProps<typeof WorkflowResultDialog>['result']>(null);
  // A managed response dialog. It takes the place of the generic result
  // message - but ONLY on success: on failure the reason matters more than
  // the fields the dialog was configured to show.
  const [responseDialog, setResponseDialog] = useState<{
    title?: string;
    fields: any[];
    result: any;
  } | null>(null);

  // Get action buttons from properties
  const getActionButtons = useCallback((): ActionButtonConfig[] => {
    try {
      if (component.properties?.actionButtons) {
        return JSON.parse(component.properties.actionButtons);
      }
    } catch (e) {
      console.error('Error parsing action buttons:', e);
    }
    return [];
  }, [component.properties?.actionButtons]);

  /**
   * Selection-wide placeholders: `${selection.FIELD}` becomes a JSON array of that field over all selected rows and
   * `${selection.count}` their number. They are resolved before ordinary placeholders, so a body can mix the clicked
   * row's values with the whole selection.
   */
  const substituteSelection = useCallback(
    (template: string, rows: any[]): string =>
      template.replace(/\$\{selection\.([A-Za-z0-9_.]+)\}/g, (_m, field) => {
        if (field === 'count') return String(rows.length);
        const values = rows.map(row => (row == null ? undefined : row[field])).filter(value => value !== undefined && value !== null && value !== '');
        return JSON.stringify(values);
      }),
    []
  );

  // HTTP action: call a configured service endpoint for the selection
  const executeHttpAction = useCallback(async (action: ActionButtonConfig, selectedData: any) => {
    const rows = Array.isArray(selectedData) ? selectedData : [selectedData].filter(Boolean);
    const row = rows[0];
    const url = substituteVars(substituteSelection(action.httpUrl || '', rows), row);
    const method = action.httpMethod || 'POST';
    let body: string | undefined;
    if (method !== 'GET' && action.httpBodyTemplate) {
      body = substituteVars(substituteSelection(action.httpBodyTemplate, rows), row);
    }
    try {
      const response = await fetch(url.startsWith('http') ? url : `${getBackendUrl()}${url}`, {
        method,
        headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
        body,
        credentials: 'include'
      });
      const text = await response.text();
      let pretty = text;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch (_ignored) {
        /* response is not JSON */
      }
      if (response.ok) {
        // The data changed -> reload every affected widget
        document.dispatchEvent(new CustomEvent('appbuilder-data-changed', { detail: { source: action.id } }));
      }
      // Only show the success dialog if requested; always report failures
      if (!response.ok || action.showResponseDialog !== false) {
        setWorkflowResult({
          success: response.ok,
          message: response.ok
            ? pretty
            : t('table.actionFailedStatus', {
                defaultValue: 'Action "{{label}}" failed (status {{status}}): {{detail}}',
                label: action.label,
                status: response.status,
                detail: pretty
              }),
          data: row,
          workflow: action.label,
          errorLevel: response.ok ? undefined : 'error'
        });
      }
    } catch (err) {
      setWorkflowResult({
        success: false,
        message: t('table.actionFailed', {
          defaultValue: 'Action "{{label}}" failed: {{detail}}',
          label: action.label,
          detail: err instanceof Error ? err.message : String(err)
        }),
        data: row,
        workflow: action.label,
        errorLevel: 'error'
      });
    }
  }, []);

  // Four-eyes approval: only the data travels (rows, dialog inputs, page parameters and filters). The server
  // builds the workflow input from the stored button when the request is raised and runs exactly that input.
  const submitApprovalRequest = useCallback(
    async (action: ActionButtonConfig, selectedData: any) => {
      const rows = Array.isArray(selectedData) ? selectedData : selectedData ? [selectedData] : [];
      const inputs = (window as any).appBuilderActionInputs || {};
      (window as any).appBuilderActionInputs = undefined;
      try {
        const resp = await fetch(`${getBackendUrl()}/api/approvals`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            pageId: resolvedPageId,
            componentId: component.id,
            buttonId: action.id,
            rows,
            inputs,
            params: getPageParams(),
            filters: (window as any).appBuilderPageFilters || {}
          })
        });
        const result = await resp.json();
        if (!resp.ok) {
          throw new Error(result?.message || result?.error || `Status ${resp.status}`);
        }
        document.dispatchEvent(new CustomEvent('appbuilder-approvals-changed'));
        setWorkflowResult({
          success: true,
          message:
            t('table.approvalSubmitted', {
              defaultValue: 'Submitted for approval (request #{{id}}).',
              id: result.id
            }) +
            (action.approverRole
              ? ' ' +
                t('table.approvalRoleRequired', {
                  defaultValue: 'Required role: {{role}}.',
                  role: action.approverRole
                })
              : '') +
            ' ' +
            t('table.approvalSecondUser', {
              defaultValue: 'A second user has to confirm the action in the approval queue.'
            }),
          data: rows[0],
          workflow: action.label
        });
      } catch (err) {
        setWorkflowResult({
          success: false,
          message: t('table.approvalRequestFailed', {
            defaultValue: 'The approval request failed: {{detail}}',
            detail: err instanceof Error ? err.message : String(err)
          }),
          data: rows[0],
          workflow: action.label,
          errorLevel: 'error'
        });
      }
    },
    [resolvedPageId, component.id]
  );

  /** Load and show a managed response dialog. */
  const showResponseDialog = useCallback(async (dialogId: number, result: any) => {
    try {
      const resp = await fetch(`${getBackendUrl()}/api/appbuilder/dialogs/${dialogId}`, {
        headers: getAuthHeaders(true),
        credentials: 'include'
      });
      if (!resp.ok) return false;
      const definition = await resp.json();
      const fields = definition.fieldsJson ? JSON.parse(definition.fieldsJson) : [];
      if (!Array.isArray(fields) || fields.length === 0) return false;
      setResponseDialog({ title: definition.title, fields, result: result });
      return true;
    } catch (e) {
      return false;
    }
  }, []);

  const handleActionClick = useCallback(
    (action: ActionButtonConfig & { successLink?: { [key: string]: unknown; label?: string }; successMessage?: string }, selectedData: any) => {
      console.log(`Action button "${action.label}" clicked with workflow: ${action.workflow}`);
      console.log('Selected data:', selectedData);

      // Buttons that need a second pair of eyes are NEVER run directly.
      if (action.requiresApproval) {
        submitApprovalRequest(action, selectedData);
        return;
      }

      if (action.actionType === 'http') {
        executeHttpAction(action, selectedData);
        return;
      }

      // Real execution: resolve the workflow by name and run it.
      (async () => {
        const row = Array.isArray(selectedData) ? selectedData[0] : selectedData;
        try {
          // Only the workflows this page's workspace may run, so a name other workspaces use cannot mislead.
          const pageId = pageRunHeaders()[PAGE_HEADER];
          const listResp = await fetch(`${getBackendUrl()}/api/workflows${pageId ? `?pageId=${pageId}` : ''}`, {
            headers: getAuthHeaders(true),
            credentials: 'include'
          });
          if (!listResp.ok) {
            throw new Error(
              t('table.workflowListUnavailable', {
                defaultValue: 'The workflow list could not be loaded (status {{status}})',
                status: listResp.status
              })
            );
          }
          const workflows = await listResp.json();
          const wf = Array.isArray(workflows)
            ? workflows.find((w: any) => String(w.name || '').toLowerCase() === String(action.workflow || '').toLowerCase())
            : null;
          if (!wf) {
            throw new Error(
              t('table.workflowNotFound', {
                defaultValue: 'Workflow "{{name}}" was not found - create and publish it under /workflows',
                name: action.workflow
              })
            );
          }
          // The row's fields are available to the workflow directly. On top of
          // that ALL selected rows as 'rows' plus their count: only this lets a
          // workflow process a multiple selection - before, everything but the
          // first row was lost.
          const allRows = Array.isArray(selectedData) ? selectedData : row ? [row] : [];
          // Fixed values of the button, so several buttons can drive the same workflow with different arguments.
          const fixedValues = fixedWorkflowValues(action.workflowInput, action.label, row, t);
          // Field restriction: empty = send everything, otherwise only the
          // named fields. A row easily has 70 columns and the workflow usually
          // needs a handful of them.
          const requestedFields = (action.workflowFields || '')
            .split(',')
            .map(f => f.trim())
            .filter(Boolean);
          const restrict = (row: any) => {
            if (!row || requestedFields.length === 0) return row;
            const compact: Record<string, any> = {};
            requestedFields.forEach(f => {
              if (f in row) compact[f] = row[f];
            });
            return compact;
          };
          // Values from the input dialog shown before execution. They used to
          // live only on the window object and never reached the workflow.
          const dialogValues = (window as any).appBuilderActionInputs || {};
          (window as any).appBuilderActionInputs = undefined;
          const requestPayload = {
            ...(restrict(row) || {}),
            ...dialogValues,
            ...fixedValues,
            rows: allRows.map(restrict),
            rowCount: allRows.length
          };
          const resp = await fetch(`${getBackendUrl()}/api/workflows/${wf.id}/execute`, {
            method: 'POST',
            headers: { ...getAuthHeaders(true), ...pageRunHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify(requestPayload),
            credentials: 'include'
          });
          const result = await resp.json();
          // The run has finished and may have written: this grid and the other widgets reload.
          if (resp.ok) document.dispatchEvent(new CustomEvent('appbuilder-data-changed', { detail: { source: action.id } }));
          // The level comes from the workflow itself (summary.level), not from a
          // guess made here. Only that makes a WARNING distinguishable at all -
          // for instance a run that completes cleanly but changes nothing.
          const short = result.summary || {};
          const severity = short.level || (resp.ok && !result.error && result.success !== false ? 'success' : 'error');
          const ok = severity !== 'error';
          // A run that stopped at an approval or a timer has not finished: say what it waits for.
          const pausedText = ok ? pausedRunText(result, t) : null;
          if (ok && !pausedText && action.responseDialogId) {
            const shown = await showResponseDialog(action.responseDialogId, result);
            // If the dialog cannot be loaded, the generic message stays -
            // otherwise the user would see nothing at all after a successful run.
            if (shown) return;
          }
          // The action may say in its own words what happens next, and where to see it (one row only).
          const linkTarget = ok && !pausedText && action.successLink && allRows.length === 1 ? internalPageLink(action.successLink, row) : null;
          setWorkflowResult({
            success: ok,
            title: action.label,
            link: linkTarget ? { href: linkTarget, label: action.successLink.label || 'Open', config: action.successLink } : undefined,
            message:
              pausedText ||
              (ok && action.successMessage ? resolveI18n(action.successMessage, t) : '') ||
              (ok ? responseMessage(result.response) : '') ||
              short.message ||
              result.error ||
              (ok
                ? t('table.finished', { defaultValue: 'Finished' })
                : t('table.requestFailedStatus', { defaultValue: 'Request failed (status {{status}})', status: resp.status })),
            data: JSON.stringify(result, null, 2),
            workflow: action.workflow,
            errorLevel: pausedText && severity === 'success' ? 'info' : severity === 'success' ? undefined : severity,
            response: ok && !pausedText ? result.response : undefined,
            stats: {
              iterations: short.iterations,
              changed: short.changed,
              failedSteps: short.failedSteps,
              writes: short.writes,
              connectorWrites: short.connectorWrites
            }
          });
        } catch (err) {
          setWorkflowResult({
            success: false,
            message: t('table.workflowFailed', {
              defaultValue: 'Workflow "{{name}}" failed: {{detail}}',
              name: action.workflow,
              detail: err instanceof Error ? err.message : String(err)
            }),
            data: row,
            workflow: action.workflow,
            errorLevel: 'error'
          });
        }
      })();
    },
    [executeHttpAction, submitApprovalRequest]
  );

  // Open approval requests per button (the status is shown on the button in
  // the action bar).
  const [pendingApprovals, setPendingApprovals] = useState<Record<string, number>>({});
  const hasApprovalButtons = useMemo(
    () => getActionButtons().some(a => a.requiresApproval),

    [component.properties?.actionButtons]
  );
  useEffect(() => {
    if (!hasApprovalButtons || !resolvedPageId) return;
    let cancelled = false;
    const load = async () => {
      try {
        const resp = await fetch(`${getBackendUrl()}/api/approvals/pending-counts?pageId=${resolvedPageId}`, {
          headers: getAuthHeaders(true),
          credentials: 'include'
        });
        if (resp.ok && !cancelled) setPendingApprovals(await resp.json());
      } catch (_e) {
        /* the badge is a convenience - do not escalate errors */
      }
    };
    load();
    const onChange = () => load();
    document.addEventListener('appbuilder-approvals-changed', onChange);
    document.addEventListener('appbuilder-data-changed', onChange);
    return () => {
      cancelled = true;
      document.removeEventListener('appbuilder-approvals-changed', onChange);
      document.removeEventListener('appbuilder-data-changed', onChange);
    };
  }, [hasApprovalButtons, resolvedPageId]);

  return {
    getActionButtons,
    handleActionClick,
    pendingApprovals,
    responseDialog,
    setResponseDialog,
    workflowResult,
    setWorkflowResult
  };
}
