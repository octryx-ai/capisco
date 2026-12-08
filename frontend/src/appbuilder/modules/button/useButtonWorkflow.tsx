import { responseMessage } from '../aggrid/components/workflowResponseView';
import type { TFunc } from '../../../utils/translateFunction';
import type { ContainerComponent } from '../../types/component';
import type { EventChainExecutionResult } from '../../events/types';
import React, { useCallback } from 'react';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { resolveRowBindings } from '../../utils/binding';
import WorkflowService from '../../../services/WorkflowService';
import { showNotification } from '../../utils/notification';
import { WorkflowTriggerConfig } from './types';
import { buildPayload, resolveSelectionData } from './buttonConfiguration';
import { useAppBuilderStore } from '../../store';
import { pageTarget, refreshPageQueries, setPageParam } from '../../utils/pageParams';
import { followInWindow } from '../../utils/pageWindow';
import { executePageAction, PageActionError, resolveActionParams } from '../../utils/pageActions';
import { VARIABLE_NAME } from './ButtonComponent';
import { pausedRunText } from '../../utils/workflowPause';
import type { RequestDialogSource } from '../aggrid/components/useActionRequestDialog';

interface UseButtonWorkflowOptions {
  /** The request dialog: entered values, null when cancelled, undefined when the action asks for nothing. */
  askForInputs: (source: RequestDialogSource) => Promise<Record<string, string> | null | undefined>;
  workflowServiceRef: React.MutableRefObject<WorkflowService>;
  t: TFunc;
  editMode: boolean;
  confirm: any;
  setIsExecuting: React.Dispatch<React.SetStateAction<boolean>>;
  user: any;
  setWorkflowResult: React.Dispatch<any>;
  onClick: () => void;
  fireEvent: (eventName: string, eventData?: any) => Promise<EventChainExecutionResult>;
  component: ContainerComponent;
  isExecuting: boolean;
  buttonLabel: string;
  setActionError: React.Dispatch<React.SetStateAction<string>>;
  row: Record<string, any>;
  navigate: (to: string) => void;
  mainAction: WorkflowTriggerConfig;
  hasSubActions: boolean;
  dropdownBehavior: 'menu' | 'split';
  setMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  menuOpen: boolean;
}

export function useButtonWorkflow({
  askForInputs,
  workflowServiceRef,
  t,
  editMode,
  confirm,
  setIsExecuting,
  user,
  setWorkflowResult,
  onClick,
  fireEvent,
  component,
  isExecuting,
  buttonLabel,
  setActionError,
  row,
  navigate,
  mainAction,
  hasSubActions,
  dropdownBehavior,
  setMenuOpen,
  menuOpen
}: UseButtonWorkflowOptions) {
  const executeAction = useCallback(
    async (action: WorkflowTriggerConfig, label?: string) => {
      if (!workflowServiceRef.current) {
        showNotification(t('widget.button.serviceUnavailable', { defaultValue: 'The workflow service is unavailable' }), 'error');
        return;
      }

      const workflowIdentifier = action.workflowName || action.workflowId;
      if (!workflowIdentifier) {
        showNotification(t('widget.button.noWorkflow', { defaultValue: 'No workflow selected' }), 'error');
        return;
      }

      const selection = resolveSelectionData(action);

      if (action.requiresSelection) {
        const hasSelection = action.allowMultiSelect ? Array.isArray(selection) && selection.length > 0 : Boolean(selection);

        if (!hasSelection) {
          showNotification(t('widget.button.selectFirst', { defaultValue: 'Please select records first.' }), 'info');
          return;
        }
      }

      let inputs: Record<string, string> | null | undefined;
      if (!editMode) {
        try {
          inputs = await askForInputs({ ...action, label: label || action.workflowLabel || workflowIdentifier });
        } catch (error: any) {
          showNotification(
            t('table.dialogNotLoaded', {
              defaultValue: 'The dialog for this button could not be loaded: {{reason}}',
              reason: error?.message || String(error)
            }),
            'error'
          );
          return;
        }
        if (inputs === null) return;
      }

      if (!editMode && action.confirmationRequired) {
        const confirmationText =
          action.confirmationMessage ||
          t('widget.button.confirmRun', {
            defaultValue: 'Run workflow "{{name}}"?',
            name: label || workflowIdentifier
          });
        // No window.confirm: suppressed in embedded views - the button then
        // looks as though it does nothing.
        const confirmed = await confirm({ message: confirmationText, danger: false });
        if (!confirmed) {
          return;
        }
      }

      const payload = buildPayload(action, selection, inputs);

      try {
        setIsExecuting(true);
        let result;
        if (action.workflowName) {
          result = await workflowServiceRef.current.executeWorkflow(action.workflowName, payload, {
            includeUserContext: true,
            user
          });
        } else if (action.workflowId) {
          result = await workflowServiceRef.current.executeWorkflowById(action.workflowId, payload, {
            includeUserContext: true,
            user
          });
        }

        if (result?.success !== false && action.resultVariable && /^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(action.resultVariable)) {
          useAppBuilderStore.getState().setGlobalVariable(action.resultVariable, result?.data);
        }
        if (result && result.success !== false) {
          // The run has finished and may have written: grids reload, and page queries when the button asks for it.
          document.dispatchEvent(new CustomEvent('appbuilder-data-changed', { detail: { source: component.id } }));
          const refreshQueries = component.properties?.refreshQueries;
          if (refreshQueries === true || refreshQueries === 'true') await refreshPageQueries();
        }
        const successText =
          result?.success === true && typeof action.successText === 'string' && action.successText.trim() ? resolveI18n(action.successText.trim(), t) : '';
        const workflowLabel = result?.workflowName || action.workflowName || label || 'Workflow';
        if (result?.success === false) {
          const errorMessage = result?.error || t('widget.workflowFailed', { defaultValue: 'The workflow could not be run.' });
          setWorkflowResult({
            success: false,
            message: errorMessage,
            data: result?.data,
            workflow: workflowLabel,
            errorLevel: 'error'
          });
        } else if (pausedRunText(result, t)) {
          // The workflow is paused (approval or timer) - tell the user what is being waited for
          const reason = pausedRunText(result, t);
          setWorkflowResult({
            success: true,
            message: t('widget.button.startedWithReason', {
              defaultValue: '{{workflow}} started - {{reason}}',
              workflow: workflowLabel,
              reason
            }),
            data: result?.approvalId ? { approvalId: result.approvalId } : result?.jobId ? { jobId: result.jobId } : undefined,
            workflow: workflowLabel,
            errorLevel: 'info'
          });
        } else if (action.showResultDialog !== false) {
          setWorkflowResult({
            success: true,
            message:
              successText ||
              responseMessage(result?.response) ||
              t('widget.button.ranSuccessfully', {
                defaultValue: '{{workflow}} ran successfully',
                workflow: workflowLabel
              }),
            data: result?.data,
            response: result?.response,
            workflow: workflowLabel
          });
        } else {
          showNotification(
            successText ||
              t('widget.button.started', {
                defaultValue: '{{workflow}} started',
                workflow: workflowLabel
              }),
            'success'
          );
        }
      } catch (error: any) {
        const message = error?.message || t('widget.button.unknownError', { defaultValue: 'Unknown error while running the workflow' });
        console.error('Workflow execution failed', error);
        showNotification(message, 'error');
      } finally {
        setIsExecuting(false);
      }
    },
    [editMode, user, t, component.id, component.properties?.refreshQueries, askForInputs]
  );

  const handlePrimaryClick = useCallback(
    async (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();

      if (editMode) {
        onClick?.();
        return;
      }

      // Fire onClick event
      await fireEvent('onClick', { nativeEvent: event });

      // Page actions without a workflow: reload the page's queries and/or go to
      // another page with parameters (values may be {{row.x}}, {{params.x}} ...).
      const pageProps = component.properties || {};

      // Server action (properties.serverAction): validated and authorised on the server.
      const serverAction = String(pageProps.serverAction || '').trim();
      if (serverAction) {
        if (isExecuting) return;
        const confirmText = resolveI18n(pageProps.confirmText || '', t);
        // Neutral dialog titled and confirmed with the button's own words - never the default "delete" dialog.
        if (confirmText && !(await confirm({ title: buttonLabel, message: confirmText, confirmText: buttonLabel, danger: pageProps.confirmDanger === true })))
          return;
        setIsExecuting(true);
        setActionError(null);
        const resultVariable = String(pageProps.resultVariable || '').trim();
        try {
          const params = resolveActionParams(
            pageProps.serverActionParams || '{}',
            row,
            pageProps.autoIdempotencyKey === true || pageProps.autoIdempotencyKey === 'true'
          );
          const result = await executePageAction(serverAction, params);
          const resultParam = String(pageProps.resultParam || '').trim();
          const resultField = String(pageProps.resultField || '').trim() || Object.keys(result)[0];
          if (resultParam && resultField && result[resultField] !== undefined) setPageParam(resultParam, result[resultField]);
          // The whole answer as a Builder variable ({{variables.<name>.field}}), e.g. a check's message.
          if (VARIABLE_NAME.test(resultVariable)) useAppBuilderStore.getState().setGlobalVariable(resultVariable, result);
          await refreshPageQueries();
          const success = resolveI18n(pageProps.successText || '', t);
          if (pageProps.silent !== true && pageProps.silent !== 'true') {
            showNotification(success || t('widget.button.actionDone', { defaultValue: 'Done.' }), 'success');
          }
        } catch (error: any) {
          // A stale result (e.g. an earlier check token) must not outlive a failed attempt.
          const staleParam = String(pageProps.resultParam || '').trim();
          if (staleParam) setPageParam(staleParam, '');
          if (VARIABLE_NAME.test(resultVariable)) useAppBuilderStore.getState().deleteGlobalVariable(resultVariable);
          const message = error?.message || t('widget.button.actionFailed', { defaultValue: 'The action failed.' });
          // The error stays at the button until the next attempt; a toast alone is easily missed.
          setActionError(message);
          showNotification(message, 'error');
          // The server answered: what the page shows may be stale (e.g. a run already started elsewhere).
          if (error instanceof PageActionError && error.status > 0 && error.key !== 'pageAction.invalidParams') {
            try {
              await refreshPageQueries();
            } catch {
              /* the error above is what matters */
            }
          }
        } finally {
          setIsExecuting(false);
        }
        return;
      }

      // setParams: write page parameters without leaving the page (e.g. choose an operation of a row).
      if (pageProps.setParams) {
        let wanted: Record<string, unknown> | null = null;
        try {
          wanted = typeof pageProps.setParams === 'string' ? JSON.parse(pageProps.setParams) : pageProps.setParams;
        } catch {
          wanted = null;
        }
        if (wanted && typeof wanted === 'object' && !Array.isArray(wanted)) {
          Object.entries(wanted).forEach(([name, value]) => setPageParam(name, resolveAll(resolveRowBindings(value, row), row)));
        }
      }

      const refresh = pageProps.refreshQueries === true || pageProps.refreshQueries === 'true';
      const navigateTo = String(pageProps.navigateTo || '').trim();
      // With a workflow the queries reload after the run (executeAction), not before it.
      const runsWorkflow = Boolean(mainAction.workflowName || mainAction.workflowId);
      if (refresh && (!runsWorkflow || navigateTo)) await refreshPageQueries();
      if (navigateTo) {
        let params: Record<string, unknown> | null = null;
        try {
          params =
            typeof pageProps.navigateParams === 'string'
              ? pageProps.navigateParams.trim()
                ? JSON.parse(pageProps.navigateParams)
                : null
              : pageProps.navigateParams || null;
        } catch {
          params = null;
        }
        const target = pageTarget(navigateTo, params);
        // navigateOpenIn 'window': the page opens in a window over this one (utils/pageWindow), the page stays as it is
        if (target && followInWindow({ openIn: pageProps.navigateOpenIn }, target, buttonLabel)) return;
        if (target) navigate(target);
        else showNotification(t('widget.button.invalidTarget', { defaultValue: 'Invalid page target.' }), 'error');
        return;
      }
      if (refresh && !mainAction.workflowName && !mainAction.workflowId) return;

      if (hasSubActions && dropdownBehavior === 'menu') {
        if (!mainAction.workflowName && !mainAction.workflowId) {
          setMenuOpen(prev => !prev);
          return;
        }

        if (menuOpen) {
          setMenuOpen(false);
        }
      }

      executeAction(mainAction, buttonLabel);
    },
    [
      editMode,
      onClick,
      hasSubActions,
      dropdownBehavior,
      mainAction,
      executeAction,
      buttonLabel,
      menuOpen,
      fireEvent,
      component.properties,
      navigate,
      t,
      row,
      isExecuting,
      confirm
    ]
  );

  return {
    executeAction,
    handlePrimaryClick
  };
}
