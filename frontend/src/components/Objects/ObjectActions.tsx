import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Play } from 'lucide-react';
import { CxButton } from '../ui';
import type { ObjectApi } from './objectApi';
import type { ActionInfo } from './objectTypes';

interface ObjectActionsProps {
  api: ObjectApi;
  workspace: string | null;
  type: string;
  id: string;
  actions: ActionInfo[];
}

/** The type's actions; each button runs its workflow with this object on the server. */
export const ObjectActions: React.FC<ObjectActionsProps> = ({ api, workspace, type, id, actions }) => {
  const { t } = useTranslation();
  const [running, setRunning] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  if (!actions.length) return null;
  const run = (action: ActionInfo) => {
    setRunning(action.key);
    setResult(null);
    api.act(workspace, type, id, action.key)
      .then(answer => setResult({ ok: answer?.success !== false, text: answer?.success === false
        ? String(answer.error || t('objects.actionFailed', { defaultValue: '{{action}} failed.', action: action.label }))
        : t('objects.actionDone', { defaultValue: '{{action}} done.', action: action.label }) }))
      .catch(error => setResult({ ok: false, text: String(error?.response?.data?.error || error?.response?.data?.message
        || t('objects.actionFailed', { defaultValue: '{{action}} failed.', action: action.label })) }))
      .finally(() => setRunning(null));
  };
  return (
    <div className="obj-actions">
      {actions.map(action => (
        <CxButton key={action.key} size="sm" kind="default" disabled={running !== null} onClick={() => run(action)}>
          <Play className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
          {action.label}
        </CxButton>
      ))}
      {result && <span role="status" className={result.ok ? 'obj-ok' : 'obj-error-inline'}>{result.text}</span>}
    </div>
  );
};
