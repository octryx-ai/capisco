import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, Lock, Pencil, Send, X } from 'lucide-react';
import type { ComposerDraft } from './composerDraft';
import { splitRecipients } from './composerDraft';
import { bodyHtml } from './conversationBody';
import type { Visibility } from './conversationModel';
import { SnippetPicker } from './SnippetPicker';

export interface ComposerProps {
  initial: ComposerDraft;
  title: string;
  hideInternal: boolean;
  markdown: boolean;
  sending: boolean;
  maxLength: number;
  onSend: (draft: ComposerDraft) => Promise<string | null>;
  onCancel: () => void;
  /** The conversation's reference; with it the team can insert snippets. */
  conversation?: string | null;
}

/** The inline editor under an entry (or at the top): visibility, recipients, text, optional preview, Send. */
export function ConversationComposer({ initial, title, hideInternal, markdown, sending, maxLength, onSend, onCancel, conversation }: ComposerProps) {
  const { t } = useTranslation();
  const [visibility, setVisibility] = useState<Visibility>(initial.visibility);
  const [recipients, setRecipients] = useState(initial.recipients.join(', '));
  const [text, setText] = useState('');
  const [preview, setPreview] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const note = initial.action === 'note';
  const internal = note || visibility === 'internal';

  useEffect(() => textRef.current?.focus(), []);

  const submit = async () => {
    if (sending) return;
    const draft: ComposerDraft = { ...initial, visibility: note ? 'internal' : visibility, text, recipients: internal ? [] : splitRecipients(recipients) };
    const error = await onSend(draft);
    setProblem(error);
  };

  /** Puts a snippet's text where the cursor is, or at the end. */
  const insertText = (snippet: string) => {
    const area = textRef.current;
    const at = area ? area.selectionStart : text.length;
    const end = area ? area.selectionEnd : text.length;
    setText(prev => (prev.slice(0, at) + snippet + prev.slice(end)).slice(0, maxLength));
    setPreview(false);
    requestAnimationFrame(() => textRef.current?.focus());
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void submit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    }
  };

  return (
    <form
      className={`apb-conv-composer${internal ? ' is-internal' : ''}`}
      aria-label={title}
      onSubmit={event => {
        event.preventDefault();
        void submit();
      }}
      onKeyDown={onKeyDown}
    >
      <div className="apb-conv-composer-head">
        <strong>{title}</strong>
        {!note && !hideInternal && (
          <div className="apb-conv-segmented" role="radiogroup" aria-label={t('conversation.visibility', { defaultValue: 'Visibility' })}>
            {(['public', 'internal'] as Visibility[]).map(v => (
              <button key={v} type="button" role="radio" aria-checked={visibility === v} className={visibility === v ? 'is-on' : ''} onClick={() => setVisibility(v)}>
                {v === 'public'
                  ? t('conversation.visibilityPublic', { defaultValue: 'Public' })
                  : t('conversation.visibilityInternal', { defaultValue: 'Internal' })}
              </button>
            ))}
          </div>
        )}
        {internal && (
          <span className="apb-conv-internal-tag">
            <Lock size={12} aria-hidden="true" />
            {t('conversation.internalLabel', { defaultValue: 'Internal' })}
          </span>
        )}
      </div>
      {!internal && (
        <label className="apb-conv-field">
          <span>{t('conversation.recipients', { defaultValue: 'To' })}</span>
          <input
            value={recipients}
            onChange={e => setRecipients(e.target.value)}
            placeholder={t('conversation.recipientsPlaceholder', { defaultValue: 'Addresses, separated by commas' })}
          />
        </label>
      )}
      {initial.subject && <div className="apb-conv-composer-subject">{initial.subject}</div>}
      {preview ? (
        <div className="apb-conv-body apb-conv-preview" dangerouslySetInnerHTML={{ __html: bodyHtml(text, 'markdown') || '' }} />
      ) : (
        <textarea
          ref={textRef}
          value={text}
          rows={5}
          maxLength={maxLength}
          aria-label={t('conversation.message', { defaultValue: 'Message' })}
          placeholder={
            note
              ? t('conversation.notePlaceholder', { defaultValue: 'Note for the team (not sent to anyone outside)' })
              : t('conversation.messagePlaceholder', { defaultValue: 'Write a message' })
          }
          onChange={e => setText(e.target.value)}
        />
      )}
      {problem && (
        <p className="apb-conv-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="apb-conv-composer-foot">
        <span className="apb-conv-hint">{t('conversation.sendHint', { defaultValue: 'Ctrl+Enter or Cmd+Enter sends' })}</span>
        {conversation && !hideInternal && <SnippetPicker conversation={conversation} onInsert={insertText} />}
        {markdown && (
          <button type="button" className="apb-conv-btn" aria-pressed={preview} onClick={() => setPreview(p => !p)}>
            {preview ? <Pencil size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
            {preview ? t('conversation.edit', { defaultValue: 'Edit' }) : t('conversation.preview', { defaultValue: 'Preview' })}
          </button>
        )}
        <button type="button" className="apb-conv-btn" onClick={onCancel}>
          <X size={14} aria-hidden="true" />
          {t('conversation.cancel', { defaultValue: 'Cancel' })}
        </button>
        <button type="submit" className="apb-conv-btn is-primary" disabled={sending}>
          <Send size={14} aria-hidden="true" />
          {sending ? t('conversation.sending', { defaultValue: 'Sending...' }) : t('conversation.send', { defaultValue: 'Send' })}
        </button>
      </div>
    </form>
  );
}
