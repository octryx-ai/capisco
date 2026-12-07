import React, { Fragment, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import { dateLocale } from '../../../utils/intlLocale';
import { ConversationComposer } from './ConversationComposer';
import { ConversationEntryCard } from './ConversationEntryCard';
import { ConversationEventLine } from './ConversationEventLine';
import { ConversationSplit } from './ConversationSplit';
import { ConversationToolbar } from './ConversationToolbar';
import { draftFor, entryActionsOf, type ComposerAction, type ComposerDraft } from './composerDraft';
import { dayKey, latestEntry, matchesFilter, sortEntries, type ConversationEntry, type EntryFilter } from './conversationModel';
import { dayLabel } from './conversationTime';
import { useConversationEntries } from './useConversationEntries';
import { useConversationSend } from './useConversationSend';
import './conversation.css';

interface OpenComposer {
  key: string;
  entry: ConversationEntry | null;
  draft: ComposerDraft;
}

const NEW_KEY = '__new__';
const FILTERS: EntryFilter[] = ['all', 'messages', 'notes', 'events'];

/** Help-desk style conversation of one record: messages, notes and events with inline composers that start a workflow. */
export function ConversationComponent({ component, editMode }: ComponentRenderProps) {
  const { t, i18n } = useTranslation();
  const props = component.properties || {};
  const data = useConversationEntries(props, editMode);
  const { send, sending, maxLength } = useConversationSend(component, editMode, data.reload, data.hideInternal);
  const [filter, setFilter] = useState<EntryFilter>('all');
  const [order, setOrder] = useState<'asc' | 'desc'>(props.sortOrder === 'desc' ? 'desc' : 'asc');
  const [composer, setComposer] = useState<OpenComposer | null>(null);
  const [highlighted, setHighlighted] = useState('');
  const [splitting, setSplitting] = useState<ConversationEntry | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const locale = dateLocale(i18n?.resolvedLanguage || i18n?.language);
  const format = props.bodyFormat === 'markdown' ? 'markdown' : 'text';
  const collapseLines = Number(props.collapseLines) > 0 ? Number(props.collapseLines) : 12;
  const configured = entryActionsOf(props.entryActions).filter(a => a !== 'note' || !data.hideInternal);
  const canCompose = props.newMessage !== false && props.newMessage !== 'false';
  const filters = FILTERS.filter(f => f !== 'notes' || !data.hideInternal);

  const byId = useMemo(() => new Map(data.entries.map(e => [e.id, e])), [data.entries]);
  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map(f => [f, data.entries.filter(e => matchesFilter(e, f)).length])) as Record<EntryFilter, number>,
    [data.entries]
  );
  const shown = useMemo(() => sortEntries(data.entries.filter(e => matchesFilter(e, filter)), order), [data.entries, filter, order]);
  const conversationRef = useMemo(() => {
    const found = data.entries.find(e => e.row && typeof e.row.conversation === 'string' && e.row.conversation);
    return editMode || data.sample || !found ? null : String(found.row.conversation);
  }, [data.entries, data.sample, editMode]);
  const latestInbound = useMemo(() => latestEntry(data.entries.filter(e => e.kind === 'in')), [data.entries]);
  const prefixes = {
    reply: t('conversation.replyPrefix', { defaultValue: 'Re:' }),
    forward: t('conversation.forwardPrefix', { defaultValue: 'Fwd:' })
  };

  const open = (action: ComposerAction, entry: ConversationEntry | null) =>
    setComposer({
      key: entry ? `${entry.id}:${action}` : NEW_KEY,
      entry,
      draft: draftFor(action, entry, { hideInternal: data.hideInternal, latestInbound, prefixes })
    });

  const scrollTo = (id: string) => {
    const nodes = listRef.current ? Array.from(listRef.current.querySelectorAll<HTMLElement>('[data-entry-id]')) : [];
    const target = nodes.find(el => el.dataset.entryId === id);
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    setHighlighted(id);
  };

  const titleFor = (draft: ComposerDraft, entry: ConversationEntry | null) => {
    const who = entry?.author || entry?.address || '';
    if (draft.action === 'reply') return t('conversation.replyTo', { defaultValue: 'Reply to {{author}}', author: who });
    if (draft.action === 'replyAll') return t('conversation.replyAllTitle', { defaultValue: 'Reply to all' });
    if (draft.action === 'forward') return t('conversation.forwardTitle', { defaultValue: 'Forward' });
    if (draft.action === 'note') return t('conversation.noteTitle', { defaultValue: 'Internal note' });
    return t('conversation.newMessage', { defaultValue: 'New message' });
  };

  const composerFor = (key: string) =>
    composer && composer.key === key ? (
      <ConversationComposer
        key={composer.key}
        initial={composer.draft}
        title={titleFor(composer.draft, composer.entry)}
        hideInternal={data.hideInternal}
        markdown={format === 'markdown'}
        sending={sending}
        maxLength={maxLength}
        conversation={conversationRef}
        onCancel={() => setComposer(null)}
        onSend={async draft => {
          const problem = await send(draft, composer.entry);
          if (!problem) setComposer(null);
          return problem;
        }}
      />
    ) : null;

  const splitWorkflowId = String(props.splitWorkflowId || '').trim();
  const canSplit = !!splitWorkflowId && !!conversationRef && !data.hideInternal && data.entries.filter(e => e.kind !== 'event').length > 1;

  const actionsFor = (entry: ConversationEntry): ComposerAction[] =>
    entry.kind === 'note' ? configured.filter(a => a === 'note') : configured;

  const title = component.content ? resolveI18n(String(component.content), t) : '';
  const emptyText = props.emptyText ? resolveI18n(String(props.emptyText), t) : t('conversation.empty', { defaultValue: 'No entries yet' });
  let lastDay: string | null = null;

  return (
    <section className={`apb-conv${props.density === 'compact' ? ' is-compact' : ''}`}>
      {title && <h2 className="apb-conv-title">{title}</h2>}
      <ConversationToolbar
        filter={filter}
        counts={counts}
        filters={filters}
        order={order}
        canCompose={canCompose}
        onFilter={setFilter}
        onOrder={setOrder}
        onLatest={() => {
          const latest = latestEntry(shown);
          if (latest) scrollTo(latest.id);
        }}
        onNew={() => open('new', null)}
      />
      {composerFor(NEW_KEY)}
      {data.error ? (
        <p role="alert" className="apb-conv-status">
          {data.error}
        </p>
      ) : data.loading ? (
        <p role="status" className="apb-conv-status">
          {t('widget.loadingData', { defaultValue: 'Loading data...' })}
        </p>
      ) : shown.length === 0 ? (
        <p role="status" className="apb-conv-status">
          {emptyText}
        </p>
      ) : (
        <div className="apb-conv-list" ref={listRef}>
          {shown.map(entry => {
            const day = dayKey(entry.time);
            const separator = day !== lastDay;
            lastDay = day;
            return (
              <Fragment key={entry.id}>
                {separator && (
                  <div className="apb-conv-day" role="separator">
                    <span>{dayLabel(entry.time, locale, t)}</span>
                  </div>
                )}
                {entry.kind === 'event' ? (
                  <ConversationEventLine entry={entry} locale={locale} />
                ) : (
                  <ConversationEntryCard
                    entry={entry}
                    parent={entry.parentId ? byId.get(entry.parentId) || null : null}
                    format={format}
                    locale={locale}
                    actions={actionsFor(entry)}
                    collapseLines={collapseLines}
                    highlighted={highlighted === entry.id}
                    onAction={open}
                    onJump={scrollTo}
                    onSplit={canSplit ? e => { setComposer(null); setSplitting(e); } : undefined}
                  >
                    {composerFor(`${entry.id}:${composer?.draft.action}`)}
                    {splitting?.id === entry.id && conversationRef && (
                      <ConversationSplit componentId={component.id} workflowId={splitWorkflowId} conversation={conversationRef}
                                         entryId={entry.id} subject={entry.subject || ''} onDone={() => setSplitting(null)} />
                    )}
                  </ConversationEntryCard>
                )}
              </Fragment>
            );
          })}
        </div>
      )}
      {data.truncated && <small className="apb-conv-status">{t('conversation.truncated', { defaultValue: 'Only the first entries are shown.' })}</small>}
      {data.sample && <small className="apb-conv-status">{t('widget.sampleData', { defaultValue: 'Sample data (editor mode)' })}</small>}
    </section>
  );
}
