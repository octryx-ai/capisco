import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CornerUpLeft, Forward, Lock, Paperclip, Reply, ReplyAll, StickyNote, Split } from 'lucide-react';
import type { ComposerAction } from './composerDraft';
import { bodyHtml, isLongBody, splitQuoted, type BodyFormat } from './conversationBody';
import { initials, type ConversationEntry } from './conversationModel';
import { clockTime, fullTime } from './conversationTime';

export interface EntryCardProps {
  entry: ConversationEntry;
  parent: ConversationEntry | null;
  format: BodyFormat;
  locale: string;
  actions: ComposerAction[];
  collapseLines: number;
  highlighted: boolean;
  onAction: (action: ComposerAction, entry: ConversationEntry) => void;
  onJump: (entryId: string) => void;
  /** With it, the team may move the entry to a new conversation (the widget's split workflow). */
  onSplit?: (entry: ConversationEntry) => void;
  children?: React.ReactNode;
}

const ACTION_ICONS: Record<string, React.ReactNode> = {
  reply: <Reply size={14} aria-hidden="true" />,
  replyAll: <ReplyAll size={14} aria-hidden="true" />,
  forward: <Forward size={14} aria-hidden="true" />,
  note: <StickyNote size={14} aria-hidden="true" />
};

/** A stable hue per author, so the same person keeps the same avatar colour. */
const hueOf = (name: string): number => [...name].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 360, 7);

/** The rendered text of one body part: Markdown through the sanitiser, plain text as React text. */
export function EntryBodyText({ text, format }: { text: string; format: BodyFormat }) {
  const html = bodyHtml(text, format);
  return html !== null ? <div className="apb-conv-md" dangerouslySetInnerHTML={{ __html: html }} /> : <div className="apb-conv-plain">{text}</div>;
}

/** One message or note as a full-width card: author line, recipients, subject, body with folded quotes, attachments, actions. */
export function ConversationEntryCard({ entry, parent, format, locale, actions, collapseLines, highlighted, onAction, onJump, onSplit, children }: EntryCardProps) {
  const { t } = useTranslation();
  const [allRecipients, setAllRecipients] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [quotesOpen, setQuotesOpen] = useState(false);
  const segments = useMemo(() => splitQuoted(entry.body), [entry.body]);
  const long = isLongBody(entry.body, collapseLines, collapseLines * 100);
  const internal = entry.visibility === 'internal';
  const shownRecipients = allRecipients ? entry.recipients : entry.recipients.slice(0, 2);
  const label = (action: ComposerAction) =>
    action === 'reply'
      ? t('conversation.reply', { defaultValue: 'Reply' })
      : action === 'replyAll'
        ? t('conversation.replyAll', { defaultValue: 'Reply all' })
        : action === 'forward'
          ? t('conversation.forward', { defaultValue: 'Forward' })
          : t('conversation.addNote', { defaultValue: 'Add note' });
  const kindText =
    entry.kind === 'note'
      ? t('conversation.kindNote', { defaultValue: 'Note' })
      : entry.kind === 'out'
        ? t('conversation.kindOut', { defaultValue: 'Sent' })
        : t('conversation.kindIn', { defaultValue: 'Received' });

  return (
    <article
      id={`conv-entry-${entry.id}`}
      data-entry-id={entry.id}
      className={`apb-conv-entry is-${entry.kind}${internal ? ' is-internal' : ''}${highlighted ? ' is-highlighted' : ''}`}
      aria-label={`${kindText}: ${entry.author || entry.address}`}
    >
      <header className="apb-conv-entry-head">
        <span className="apb-conv-avatar" aria-hidden="true" style={{ '--conv-hue': hueOf(entry.author || entry.address) } as React.CSSProperties}>
          {initials(entry.author, entry.address)}
        </span>
        <div className="apb-conv-who">
          <span className="apb-conv-author">{entry.author || entry.address || t('conversation.unknownAuthor', { defaultValue: 'Unknown' })}</span>
          {entry.address && entry.author && <span className="apb-conv-address">{entry.address}</span>}
          <span className="apb-conv-kind">{kindText}</span>
        </div>
        {internal && (
          <span className="apb-conv-internal-tag">
            <Lock size={12} aria-hidden="true" />
            {t('conversation.internalLabel', { defaultValue: 'Internal' })}
          </span>
        )}
        <time className="apb-conv-time" dateTime={entry.time === null ? undefined : new Date(entry.time).toISOString()} title={fullTime(entry.time, locale)}>
          {clockTime(entry.time, locale, entry.rawTime)}
        </time>
      </header>
      {entry.recipients.length > 0 && (
        <div className="apb-conv-recipients">
          <span>{t('conversation.recipients', { defaultValue: 'To' })}:</span> {shownRecipients.join(', ')}
          {entry.recipients.length > 2 && (
            <button type="button" className="apb-conv-link" aria-expanded={allRecipients} onClick={() => setAllRecipients(v => !v)}>
              {allRecipients
                ? t('conversation.fewerRecipients', { defaultValue: 'less' })
                : t('conversation.moreRecipients', { defaultValue: '+{{n}} more', n: entry.recipients.length - 2 })}
            </button>
          )}
        </div>
      )}
      {entry.subject && <div className="apb-conv-subject">{entry.subject}</div>}
      {entry.parentId && (
        <button type="button" className="apb-conv-parent" disabled={!parent} onClick={() => onJump(entry.parentId)}>
          <CornerUpLeft size={12} aria-hidden="true" />
          {parent
            ? t('conversation.inReplyTo', { defaultValue: 'In reply to {{author}}, {{time}}', author: parent.author || parent.address, time: fullTime(parent.time, locale) })
            : t('conversation.inReplyToHidden', { defaultValue: 'In reply to an entry that is not shown' })}
        </button>
      )}
      <div className={`apb-conv-body${long && !expanded ? ' is-collapsed' : ''}`}>
        {segments.map((segment, i) =>
          segment.quoted ? (
            <div key={i} className="apb-conv-quote">
              <button type="button" className="apb-conv-link" aria-expanded={quotesOpen} onClick={() => setQuotesOpen(v => !v)}>
                {quotesOpen
                  ? t('conversation.hideQuoted', { defaultValue: 'Hide quoted text' })
                  : t('conversation.showQuoted', { defaultValue: 'Show quoted text' })}
              </button>
              {quotesOpen && <blockquote className="apb-conv-plain">{segment.text}</blockquote>}
            </div>
          ) : (
            <EntryBodyText key={i} text={segment.text} format={format} />
          )
        )}
      </div>
      {long && (
        <button type="button" className="apb-conv-link apb-conv-more" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>
          {expanded ? t('conversation.showLess', { defaultValue: 'Show less' }) : t('conversation.showMore', { defaultValue: 'Show more' })}
        </button>
      )}
      {entry.attachments.length > 0 && (
        <ul className="apb-conv-attachments" aria-label={t('conversation.attachments', { defaultValue: 'Attachments' })}>
          {entry.attachments.map((file, i) => (
            <li key={`${file.url}-${i}`}>
              <a href={file.url} target="_blank" rel="noopener noreferrer">
                <Paperclip size={12} aria-hidden="true" />
                {file.name}
              </a>
            </li>
          ))}
        </ul>
      )}
      {(actions.length > 0 || onSplit) && (
        <footer className="apb-conv-actions">
          {actions.map(action => (
            <button key={action} type="button" className="apb-conv-btn" onClick={() => onAction(action, entry)}>
              {ACTION_ICONS[action]}
              {label(action)}
            </button>
          ))}
          {onSplit && (
            <button type="button" className="apb-conv-btn" onClick={() => onSplit(entry)}>
              <Split size={14} aria-hidden="true" />
              {t('conversation.split', { defaultValue: 'Move to new conversation' })}
            </button>
          )}
        </footer>
      )}
      {children}
    </article>
  );
}
