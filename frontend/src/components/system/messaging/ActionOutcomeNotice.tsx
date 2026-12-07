import { useTranslation } from 'react-i18next';
import type { ActionOutcome } from './moduleSectionModel';

/** What a module button reported, as a card: its message, a plain-text preview and detail lines. */
export function ActionOutcomeNotice({ outcome }: { outcome: ActionOutcome }) {
  const { t } = useTranslation();
  const message = outcome.message || (outcome.ok
    ? t('messaging.actionDone', { defaultValue: 'Done.' })
    : t('messaging.actionFailed', { defaultValue: 'The action failed.' }));
  return (
    <div className="cx-table-card msg-outcome-card" role={outcome.ok ? 'status' : 'alert'}>
      <p className={outcome.ok ? 'msg-outcome' : 'msg-outcome msg-outcome--error'}>{message}</p>
      {outcome.preview != null && <pre className="msg-preview">{outcome.preview}</pre>}
      {(outcome.details || []).length > 0 && (
        <ul className="msg-details">{outcome.details.map(line => <li key={line}>{line}</li>)}</ul>
      )}
    </div>
  );
}
