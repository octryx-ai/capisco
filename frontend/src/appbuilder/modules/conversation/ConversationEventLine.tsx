import { Activity, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ConversationEntry } from './conversationModel';
import { clockTime, fullTime } from './conversationTime';

/** A system event as a compact line between the messages: what happened, who did it, when. */
export function ConversationEventLine({ entry, locale }: { entry: ConversationEntry; locale: string }) {
  const { t } = useTranslation();
  const what = entry.subject || entry.body;
  return (
    <div id={`conv-entry-${entry.id}`} data-entry-id={entry.id} className={`apb-conv-event${entry.visibility === 'internal' ? ' is-internal' : ''}`} role="note">
      <Activity size={13} aria-hidden="true" />
      <span className="apb-conv-event-text">
        {what}
        {entry.author && <span className="apb-conv-event-author"> · {entry.author}</span>}
      </span>
      {entry.visibility === 'internal' && (
        <span className="apb-conv-internal-tag" title={t('conversation.internalLabel', { defaultValue: 'Internal' })}>
          <Lock size={11} aria-hidden="true" />
        </span>
      )}
      <time dateTime={entry.time === null ? undefined : new Date(entry.time).toISOString()} title={fullTime(entry.time, locale)}>
        {clockTime(entry.time, locale, entry.rawTime)}
      </time>
    </div>
  );
}
