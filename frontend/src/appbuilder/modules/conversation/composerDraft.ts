import type { ConversationEntry, Visibility } from './conversationModel';

/** What a composer was opened for: an answer to an entry, a forward, a note or a new message at the top. */
export type ComposerAction = 'reply' | 'replyAll' | 'forward' | 'note' | 'new';

export const ENTRY_ACTIONS: ComposerAction[] = ['reply', 'replyAll', 'forward', 'note'];

export interface ComposerDraft {
  action: ComposerAction;
  /** The entry answered or forwarded; empty for a new message. */
  entryId: string;
  visibility: Visibility;
  text: string;
  recipients: string[];
  subject: string;
}

export type DraftProblem =
  | 'textRequired'
  | 'textTooLong'
  | 'recipientsRequired'
  | 'tooManyRecipients'
  | 'recipientInvalid'
  | 'internalNotAllowed';

export const MAX_RECIPIENTS = 50;
const CONTROL = /[\u0000-\u001f\u007f]/;

/** The entry actions a widget offers (comma list); unknown words are ignored. */
export const entryActionsOf = (raw: unknown): ComposerAction[] => {
  const wanted = String(raw ?? ENTRY_ACTIONS.join(',')).split(',').map(a => a.trim());
  return ENTRY_ACTIONS.filter(a => wanted.includes(a));
};

const unique = (list: string[]): string[] => {
  const seen = new Set<string>();
  return list.filter(item => {
    const key = item.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/** Recipients a composer starts with: the sender of a received message, or the recipients of a sent one. */
export const prefillRecipients = (action: ComposerAction, entry: ConversationEntry | null, latestInbound?: ConversationEntry | null): string[] => {
  if (action === 'note' || action === 'forward') return [];
  if (action === 'new') return latestInbound?.address ? [latestInbound.address] : [];
  if (!entry) return [];
  const sender = entry.kind === 'in' && entry.address ? [entry.address] : [];
  if (action === 'reply') return sender.length ? sender : unique(entry.recipients).slice(0, 1);
  return unique([...sender, ...entry.recipients]);
};

/** Subject with one reply or forward prefix, never stacked ("Re: Re: ..."). */
export const prefillSubject = (action: ComposerAction, entry: ConversationEntry | null, prefixes = { reply: 'Re:', forward: 'Fwd:' }): string => {
  const base = (entry?.subject || '').trim();
  if (!base || action === 'note' || action === 'new') return action === 'new' ? '' : base;
  const prefix = action === 'forward' ? prefixes.forward : prefixes.reply;
  return base.toLowerCase().startsWith(prefix.toLowerCase()) ? base : `${prefix} ${base}`;
};

/** A fresh draft for an action; notes are internal, and a user who may not see internal entries only writes public ones. */
export const draftFor = (
  action: ComposerAction,
  entry: ConversationEntry | null,
  options: { hideInternal?: boolean; latestInbound?: ConversationEntry | null; prefixes?: { reply: string; forward: string } } = {}
): ComposerDraft => ({
  action,
  entryId: entry?.id || '',
  visibility: action === 'note' && !options.hideInternal ? 'internal' : 'public',
  text: '',
  recipients: prefillRecipients(action, entry, options.latestInbound),
  subject: prefillSubject(action, entry, options.prefixes)
});

/** Recipients typed into the composer: separated by comma, semicolon or line break. */
export const splitRecipients = (typed: string): string[] => unique(String(typed ?? '').split(/[,;\n]/).map(r => r.trim()));

/** The first reason a draft cannot be sent, or null; the workflow still validates its input on the server. */
export const draftProblem = (draft: ComposerDraft, options: { maxLength?: number; hideInternal?: boolean } = {}): DraftProblem | null => {
  const maxLength = options.maxLength && options.maxLength > 0 ? options.maxLength : 20000;
  if (!draft.text.trim()) return 'textRequired';
  if (draft.text.length > maxLength) return 'textTooLong';
  if (options.hideInternal && (draft.visibility === 'internal' || draft.action === 'note')) return 'internalNotAllowed';
  if (draft.visibility === 'public' && draft.action !== 'note' && draft.recipients.length === 0) return 'recipientsRequired';
  if (draft.recipients.length > MAX_RECIPIENTS) return 'tooManyRecipients';
  if (draft.recipients.some(r => r.length > 254 || CONTROL.test(r))) return 'recipientInvalid';
  return null;
};
