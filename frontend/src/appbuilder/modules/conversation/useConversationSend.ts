import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunc } from '../../../utils/translateFunction';
import WorkflowService from '../../../services/WorkflowService';
import { useAuth } from '../../../context/AuthContext';
import type { ContainerComponent } from '../../types/component';
import { showNotification } from '../../utils/notification';
import { pausedRunText } from '../../utils/workflowPause';
import { DATA_CHANGED_EVENT, refreshPageData } from '../../utils/pageDataRefresh';
import type { ConversationEntry } from './conversationModel';
import { draftProblem, type ComposerDraft, type DraftProblem } from './composerDraft';
import { composerWorkflowInput } from './composerWorkflowInput';

/** The sentence shown under the composer for a draft that cannot be sent. */
export const problemText = (problem: DraftProblem, t: TFunc, maxLength: number): string => {
  switch (problem) {
    case 'textRequired':
      return t('conversation.problem.textRequired', { defaultValue: 'Write a message first.' });
    case 'textTooLong':
      return t('conversation.problem.textTooLong', { defaultValue: 'The message is longer than {{max}} characters.', max: maxLength });
    case 'recipientsRequired':
      return t('conversation.problem.recipientsRequired', { defaultValue: 'Add at least one recipient or make the message internal.' });
    case 'tooManyRecipients':
      return t('conversation.problem.tooManyRecipients', { defaultValue: 'Too many recipients.' });
    case 'recipientInvalid':
      return t('conversation.problem.recipientInvalid', { defaultValue: 'A recipient contains characters that are not allowed.' });
    default:
      return t('conversation.problem.internalNotAllowed', { defaultValue: 'You cannot write internal entries here.' });
  }
};

const isOn = (value: unknown, fallback: boolean) => (value === undefined || value === null || value === '' ? fallback : value === true || value === 'true');

/**
 * Sending a composer: checks the draft and starts the configured workflow with the mapped input.
 * After the run the page's queries rerun (refreshQueries, on by default), or only the widget's own query.
 */
export function useConversationSend(component: ContainerComponent, editMode: boolean, reload: () => Promise<unknown>, hideInternal: boolean) {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders, user } = (useAuth() as any) || {};
  const [sending, setSending] = useState(false);
  const props = component.properties || {};
  const maxLength = Number(props.maxLength) > 0 ? Number(props.maxLength) : 20000;

  /** Resolves to null after a successful run, else to the text to show at the composer. */
  const send = useCallback(
    async (draft: ComposerDraft, entry: ConversationEntry | null): Promise<string | null> => {
      if (editMode) return t('conversation.editModeNoSend', { defaultValue: 'Sending is off in the editor.' });
      const problem = draftProblem(draft, { maxLength, hideInternal });
      if (problem) return problemText(problem, t, maxLength);
      const workflowName = String(props.workflowName || '').trim();
      const workflowId = String(props.workflowId || '').trim();
      if (!workflowName && !workflowId) return t('widget.button.noWorkflow', { defaultValue: 'No workflow selected' });
      let input: Record<string, unknown>;
      try {
        input = composerWorkflowInput(props.workflowInput, draft, entry);
      } catch (error) {
        return t('conversation.inputInvalid', {
          defaultValue: 'The workflow input of this widget is not a valid JSON object: {{detail}}',
          detail: error instanceof Error ? error.message : String(error)
        });
      }
      setSending(true);
      try {
        const service = new WorkflowService(getBackendUrl, getApiHeaders);
        const options = { includeUserContext: true, user };
        const result = workflowName
          ? await service.executeWorkflow(workflowName, input, options)
          : await service.executeWorkflowById(workflowId, input, options);
        if (result?.success === false) {
          return result?.error || t('widget.workflowFailed', { defaultValue: 'The workflow could not be run.' });
        }
        // All page queries include the widget's own; without that setting only its own query reruns.
        if (isOn(props.refreshQueries, true)) await refreshPageData(component.id);
        else {
          await reload();
          document.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT, { detail: { source: component.id } }));
        }
        const paused = pausedRunText(result, t);
        if (paused) showNotification(paused, 'info');
        else if (draft.action === 'note') showNotification(t('conversation.noteAdded', { defaultValue: 'Note added.' }), 'success');
        else showNotification(t('conversation.sent', { defaultValue: 'Sent.' }), 'success');
        return null;
      } catch (error: any) {
        return error?.message || t('widget.button.unknownError', { defaultValue: 'Unknown error while running the workflow' });
      } finally {
        setSending(false);
      }
    },
    [editMode, maxLength, hideInternal, props.workflowName, props.workflowId, props.workflowInput, props.refreshQueries, getBackendUrl, getApiHeaders, user, reload, component.id, t]
  );

  return { send, sending, maxLength };
}
