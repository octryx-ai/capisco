import type { TFunc } from '../../../utils/translateFunction';
import { refreshPageQueries } from '../../utils/pageParams';
import { DATA_CHANGED_EVENT } from '../../utils/pageDataRefresh';
import { closeDrawer } from '../../utils/drawerContext';
import { showToast } from '../../utils/toast';
import type { FormSchema } from './types';

export const localizeError = (message: unknown) => String(message);

interface WorkflowFormResultArgs {
  result: any;
  schema: FormSchema;
  t: TFunc;
  drawerTarget: string | null;
  setWorkflowResult: (result: any) => void;
  /** Blocks a second submit on the same context until it is reloaded. */
  markSubmitted: () => void;
  resetValues: () => void;
  clearCommand: () => void;
}

/** Exposes, reports and follows up (reload, drawer close) a verified-shape workflow result of a form submit. */
export async function applyWorkflowFormResult({
  result,
  schema,
  t,
  drawerTarget,
  setWorkflowResult,
  markSubmitted,
  resetValues,
  clearCommand
}: WorkflowFormResultArgs): Promise<void> {
  if (!result || typeof result !== 'object' || typeof result.success !== 'boolean')
    throw new Error(
      t('widget.formbuilder.unverifiedResult', { defaultValue: 'The workflow result could not be verified. Reload the current record before retrying.' })
    );
  if (schema.exposeAsVariable) {
    (window as any)[schema.exposeAsVariable] = result;
    window.dispatchEvent(
      new CustomEvent('appbuilder-data-changed', {
        detail: { variable: schema.exposeAsVariable }
      })
    );
  }

  const workflowLabel = result?.workflowName || schema.workflowName || 'Workflow';
  // With a drawer to close, the form goes away with it: an accepted submit is a toast, not a dialog.
  const reportAccepted = (outcome: { success: true; message: string; data?: any; workflow: string; errorLevel?: 'info' | 'warning' }) => {
    if (drawerTarget) showToast(outcome.message, outcome.errorLevel || 'success');
    else setWorkflowResult(outcome);
  };
  if (result?.success === false) {
    setWorkflowResult({
      success: false,
      message: result?.error ? localizeError(result.error) : t('widget.workflowFailed', { defaultValue: 'The workflow could not be run.' }),
      data: result?.data,
      workflow: workflowLabel,
      errorLevel: 'error'
    });
  } else if (result?.status === 'paused') {
    reportAccepted({
      success: true,
      message:
        result?.pauseReason === 'approval'
          ? t('widget.formbuilder.startedWaiting', {
              defaultValue: '{{workflow}} started - waiting for an approval.',
              workflow: workflowLabel
            })
          : t('widget.formbuilder.startedRunning', {
              defaultValue: '{{workflow}} started - continues on its own.',
              workflow: workflowLabel
            }),
      workflow: workflowLabel,
      errorLevel: 'info'
    });
    if (drawerTarget) closeDrawer(drawerTarget);
  } else {
    reportAccepted({
      success: true,
      message: t('widget.button.ranSuccessfully', {
        defaultValue: '{{workflow}} ran successfully',
        workflow: workflowLabel
      }),
      data: result?.data,
      workflow: workflowLabel
    });
    if (schema.context) {
      markSubmitted();
      // Block duplicate intent while authoritative context is reloaded.
      try {
        await refreshPageQueries([schema.context.queryName, ...(schema.refreshQueries || [])]);
      } catch {
        // The accepted operation is not turned into a failed command by a read error.
        reportAccepted({
          success: true,
          workflow: workflowLabel,
          errorLevel: 'warning',
          message: t('widget.formbuilder.savedRefreshFailed', {
            defaultValue: 'Saved. The current record could not be reloaded; reload before another change.'
          })
        });
      }
    } else {
      resetValues();
      // A form without a record context (e.g. "add" or a per-row drawer action) still reloads what it names.
      if (schema.refreshQueries?.length) {
        try {
          await refreshPageQueries(schema.refreshQueries);
        } catch {
          reportAccepted({
            success: true,
            workflow: workflowLabel,
            errorLevel: 'warning',
            message: t('widget.formbuilder.savedRefreshFailed', {
              defaultValue: 'Saved. The current record could not be reloaded; reload before another change.'
            })
          });
        }
      }
    }
    // Grids and widgets with their own queries (comments, lists) reload like after a button's workflow run
    document.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT, { detail: { source: 'formbuilder', queries: schema.refreshQueries || [] } }));
    clearCommand();
    // After the reload of context + refreshQueries, so the page behind already shows the change.
    if (drawerTarget) closeDrawer(drawerTarget);
  }
}
