import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import WorkflowService from '../../../services/WorkflowService';
import { useAuth } from '../../../context/AuthContext';
import { showNotification } from '../../utils/notification';
import { refreshPageData } from '../../utils/pageDataRefresh';

interface Props {
  componentId: string;
  workflowId: string;
  conversation: string;
  entryId: string;
  subject: string;
  onDone: () => void;
}

/**
 * The inline confirmation under an entry for "Move to new conversation": it starts the widget's split workflow
 * with the conversation, the entry and the new subject, as every action in Capisco runs a workflow.
 */
export function ConversationSplit({ componentId, workflowId, conversation, entryId, subject, onDone }: Props) {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders, user } = (useAuth() as any) || {};
  const [title, setTitle] = useState(subject);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const move = async () => {
    setBusy(true);
    try {
      const result = await new WorkflowService(getBackendUrl, getApiHeaders).executeWorkflowById(workflowId,
        { conversation, entryIds: [entryId], subject: title.trim() }, { includeUserContext: true, user });
      if (result?.success === false) {
        setProblem(result?.error || t('widget.workflowFailed', { defaultValue: 'The workflow could not be run.' }));
        return;
      }
      await refreshPageData(componentId);
      showNotification(t('conversation.splitDone', { defaultValue: 'Moved to a new conversation.' }), 'success');
      onDone();
    } catch (e: any) {
      setProblem(e?.message || t('widget.button.unknownError', { defaultValue: 'Unknown error while running the workflow' }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="apb-conv-composer" role="group" aria-label={t('conversation.split', { defaultValue: 'Move to new conversation' })}>
      <strong>{t('conversation.splitQuestion', { defaultValue: 'Move this entry to a new conversation?' })}</strong>
      <label className="apb-conv-field">
        <span>{t('conversation.splitSubject', { defaultValue: 'Subject' })}</span>
        <input value={title} onChange={e => setTitle(e.target.value)} />
      </label>
      {problem && <p className="apb-conv-problem" role="alert">{problem}</p>}
      <div className="apb-conv-composer-foot">
        <button type="button" className="apb-conv-btn" onClick={onDone}>{t('conversation.cancel', { defaultValue: 'Cancel' })}</button>
        <button type="button" className="apb-conv-btn is-primary" disabled={busy} onClick={() => void move()}>
          {t('conversation.splitMove', { defaultValue: 'Move' })}
        </button>
      </div>
    </div>
  );
}
