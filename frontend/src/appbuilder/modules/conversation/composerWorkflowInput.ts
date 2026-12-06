import { substituteVars } from '../../utils/textResolve';
import type { ConversationEntry } from './conversationModel';
import type { ComposerDraft } from './composerDraft';

/** The input a new widget sends; every name can be changed, and further fields added, in the properties. */
export const DEFAULT_WORKFLOW_INPUT = JSON.stringify(
  {
    recordId: '${param.record_id}',
    action: '${composer.action}',
    entryId: '${entry.id}',
    visibility: '${composer.visibility}',
    text: '${composer.text}',
    recipients: '${composer.recipients}',
    subject: '${composer.subject}'
  },
  null,
  2
);

const own = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);
const WHOLE = /^\$\{([^}]+)\}$/;
const PLACEHOLDER = /\$\{([^}]+)\}/g;

/** The value of ${composer.x} and ${entry.x}; undefined for every other name. */
const ownValue = (name: string, draft: ComposerDraft, entry: ConversationEntry | null): unknown => {
  if (name.startsWith('composer.')) {
    const key = name.slice('composer.'.length);
    const values: Record<string, unknown> = { action: draft.action, visibility: draft.visibility, text: draft.text, recipients: draft.recipients, subject: draft.subject };
    return own(values, key) ? values[key] : '';
  }
  if (name.startsWith('entry.')) {
    if (!entry) return '';
    const key = name.slice('entry.'.length);
    const mapped: Record<string, unknown> = {
      id: entry.id, kind: entry.kind, author: entry.author, address: entry.address, recipients: entry.recipients,
      subject: entry.subject, visibility: entry.visibility, parentId: entry.parentId,
      time: entry.time === null ? '' : new Date(entry.time).toISOString()
    };
    if (own(mapped, key)) return mapped[key];
    return entry.row && own(entry.row, key) ? entry.row[key] ?? '' : '';
  }
  return undefined;
};

const valueOf = (name: string, draft: ComposerDraft, entry: ConversationEntry | null): unknown => {
  const value = ownValue(name.trim(), draft, entry);
  return value !== undefined ? value : substituteVars(`\${${name}}`, null);
};

const asText = (value: unknown): string => (Array.isArray(value) ? value.join(', ') : value === null || value === undefined ? '' : String(value));

/** One template value: a lone placeholder keeps its type (recipients stay a list), mixed text becomes a string. */
const resolve = (value: unknown, draft: ComposerDraft, entry: ConversationEntry | null): unknown => {
  if (typeof value === 'string') {
    const whole = WHOLE.exec(value);
    if (whole) return valueOf(whole[1], draft, entry);
    return value.replace(PLACEHOLDER, (_m, name) => asText(valueOf(name, draft, entry)));
  }
  if (Array.isArray(value)) return value.map(v => resolve(v, draft, entry));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolve(v, draft, entry)]));
  }
  return value;
};

/**
 * The workflow input of a send: the mapping is parsed as JSON first and its values filled in afterwards, so typed
 * text can never change the shape of the input. Throws when the mapping is not a JSON object.
 */
export const composerWorkflowInput = (mapping: unknown, draft: ComposerDraft, entry: ConversationEntry | null): Record<string, unknown> => {
  const raw = mapping === undefined || mapping === null || mapping === '' ? DEFAULT_WORKFLOW_INPUT : mapping;
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('A JSON object is expected');
  return resolve(parsed, draft, entry) as Record<string, unknown>;
};
