import { ArrowDownUp, ChevronsDown, ChevronsUp, MessageSquarePlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { EntryFilter } from './conversationModel';

export interface ToolbarProps {
  filter: EntryFilter;
  counts: Record<EntryFilter, number>;
  filters: EntryFilter[];
  order: 'asc' | 'desc';
  canCompose: boolean;
  onFilter: (filter: EntryFilter) => void;
  onOrder: (order: 'asc' | 'desc') => void;
  onLatest: () => void;
  onNew: () => void;
}

/** Filter chips with counts, the order switch, jump to latest and the New message button. */
export function ConversationToolbar({ filter, counts, filters, order, canCompose, onFilter, onOrder, onLatest, onNew }: ToolbarProps) {
  const { t } = useTranslation();
  const chipLabel = (f: EntryFilter) =>
    f === 'all'
      ? t('conversation.filterAll', { defaultValue: 'All' })
      : f === 'messages'
        ? t('conversation.filterMessages', { defaultValue: 'Messages' })
        : f === 'notes'
          ? t('conversation.filterNotes', { defaultValue: 'Notes' })
          : t('conversation.filterEvents', { defaultValue: 'Events' });
  return (
    <div className="apb-conv-toolbar">
      <div className="apb-conv-chips" role="group" aria-label={t('conversation.filter', { defaultValue: 'Show' })}>
        {filters.map(f => (
          <button key={f} type="button" className={`apb-conv-chip${filter === f ? ' is-on' : ''}`} aria-pressed={filter === f} onClick={() => onFilter(f)}>
            {chipLabel(f)}
            <span className="apb-conv-count">{counts[f]}</span>
          </button>
        ))}
      </div>
      <div className="apb-conv-tools">
        <button type="button" className="apb-conv-btn" onClick={() => onOrder(order === 'asc' ? 'desc' : 'asc')}>
          <ArrowDownUp size={14} aria-hidden="true" />
          {order === 'asc' ? t('conversation.oldestFirst', { defaultValue: 'Oldest first' }) : t('conversation.newestFirst', { defaultValue: 'Newest first' })}
        </button>
        <button type="button" className="apb-conv-btn" onClick={onLatest} disabled={counts.all === 0}>
          {order === 'asc' ? <ChevronsDown size={14} aria-hidden="true" /> : <ChevronsUp size={14} aria-hidden="true" />}
          {t('conversation.jumpLatest', { defaultValue: 'Latest' })}
        </button>
        {canCompose && (
          <button type="button" className="apb-conv-btn is-primary" onClick={onNew}>
            <MessageSquarePlus size={14} aria-hidden="true" />
            {t('conversation.newMessage', { defaultValue: 'New message' })}
          </button>
        )}
      </div>
    </div>
  );
}
