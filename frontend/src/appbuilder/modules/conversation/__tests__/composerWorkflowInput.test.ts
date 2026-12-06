/** What a composer sends: prefilled recipients and subject, the draft checks and the mapped workflow input. */
import { draftFor, draftProblem, entryActionsOf, splitRecipients, type ComposerDraft } from '../composerDraft';
import { composerWorkflowInput } from '../composerWorkflowInput';
import { fieldMapOf, mapEntries } from '../conversationModel';

const [received, sent] = mapEntries(
  [
    { id: 'm1', kind: 'in', author: 'Sam', author_address: 'sam@example.com', recipients: 'support@example.org, lead@example.org', subject: 'Login fails', queue: 'first-level' },
    { id: 'm2', kind: 'out', author: 'Robin', author_address: 'support@example.org', recipients: 'sam@example.com, lead@example.org', subject: 'Re: Login fails' }
  ],
  fieldMapOf({})
);

beforeEach(() => {
  (window as any).appBuilderPageParams = { record_id: '4711' };
});
afterEach(() => {
  delete (window as any).appBuilderPageParams;
});

test('recipients and subject are prefilled from the entry', () => {
  expect(draftFor('reply', received)).toMatchObject({ entryId: 'm1', visibility: 'public', recipients: ['sam@example.com'], subject: 'Re: Login fails' });
  expect(draftFor('replyAll', received).recipients).toEqual(['sam@example.com', 'support@example.org', 'lead@example.org']);
  expect(draftFor('reply', sent)).toMatchObject({ recipients: ['sam@example.com'], subject: 'Re: Login fails' });
  expect(draftFor('forward', sent)).toMatchObject({ recipients: [], subject: 'Fwd: Re: Login fails' });
  expect(draftFor('note', received)).toMatchObject({ visibility: 'internal', recipients: [] });
  expect(draftFor('new', null, { latestInbound: received })).toMatchObject({ entryId: '', recipients: ['sam@example.com'], subject: '' });
});

test('a draft is checked before anything runs', () => {
  const draft: ComposerDraft = { ...draftFor('reply', received), text: 'Hello' };
  expect(draftProblem(draft)).toBeNull();
  expect(draftProblem({ ...draft, text: '   ' })).toBe('textRequired');
  expect(draftProblem({ ...draft, text: 'x'.repeat(11) }, { maxLength: 10 })).toBe('textTooLong');
  expect(draftProblem({ ...draft, recipients: [] })).toBe('recipientsRequired');
  expect(draftProblem({ ...draft, recipients: [], visibility: 'internal' })).toBeNull();
  expect(draftProblem({ ...draft, recipients: ['a@example.com\r\nBcc: x@example.com'] })).toBe('recipientInvalid');
  expect(draftProblem({ ...draft, visibility: 'internal' }, { hideInternal: true })).toBe('internalNotAllowed');
  expect(draftProblem({ ...draftFor('note', received), text: 'x' }, { hideInternal: true })).toBe('internalNotAllowed');
  expect(splitRecipients('a@example.com; b@example.com,\nA@example.com')).toEqual(['a@example.com', 'b@example.com']);
  expect(entryActionsOf('note, reply, unknown')).toEqual(['reply', 'note']);
});

test('the default mapping carries entry id, visibility, text, recipients and the page parameter', () => {
  const draft = { ...draftFor('replyAll', received), text: 'All fixed' };
  expect(composerWorkflowInput(undefined, draft, received)).toEqual({
    recordId: '4711',
    action: 'replyAll',
    entryId: 'm1',
    visibility: 'public',
    text: 'All fixed',
    recipients: ['sam@example.com', 'support@example.org', 'lead@example.org'],
    subject: 'Re: Login fails'
  });
});

test('typed text cannot change the shape of the input', () => {
  const draft = { ...draftFor('reply', received), text: 'x", "admin": true, "y": "${param.record_id}' };
  const input = composerWorkflowInput('{"text":"${composer.text}","note":"from ${entry.author}: ${composer.text}"}', draft, received);
  expect(Object.keys(input)).toEqual(['text', 'note']);
  expect(input.text).toBe(draft.text);
  expect(input.note).toBe(`from Sam: ${draft.text}`);
});

test('query columns of the entry, nested values and unknown names', () => {
  const draft = { ...draftFor('note', received), text: 'Escalate' };
  const input = composerWorkflowInput({ route: { queue: '${entry.queue}', to: ['${composer.recipients}'] }, odd: '${entry.__proto__}', fixed: 3 }, draft, received);
  expect(input).toEqual({ route: { queue: 'first-level', to: [[]] }, odd: '', fixed: 3 });
  expect(composerWorkflowInput('{"id":"${entry.id}"}', { ...draftFor('new', null), text: 'x' }, null)).toEqual({ id: '' });
  expect(composerWorkflowInput('{"to":"${composer.recipients} "}', draftFor('replyAll', received), received)).toEqual({
    to: 'sam@example.com, support@example.org, lead@example.org '
  });
});

test('a mapping that is not a JSON object is refused', () => {
  const draft = { ...draftFor('reply', received), text: 'x' };
  expect(() => composerWorkflowInput('[1,2]', draft, received)).toThrow('A JSON object is expected');
  expect(() => composerWorkflowInput('{broken', draft, received)).toThrow();
});
