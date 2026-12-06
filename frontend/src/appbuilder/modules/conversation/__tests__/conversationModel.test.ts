/** Rows of the page query become conversation entries; internal entries stay out for the listed roles. */
import {
  entryKind,
  fieldMapOf,
  hidesInternal,
  initials,
  mapEntries,
  matchesFilter,
  parseAttachments,
  parseKindMap,
  parseRecipients,
  sortEntries,
  visibleEntries
} from '../conversationModel';

const rows = [
  { msg_id: 7, at: '2026-10-08 09:00:00', dir: 'customer', who: 'Sam Lee', mail: 'sam@example.com', to: '["a@example.org","b@example.org"]', text: 'Hello', scope: 'public', files: '[{"name":"a.pdf","url":"https://example.com/a.pdf"}]', reply_to: '' },
  { msg_id: 8, at: 1791450000, dir: 'agent', who: 'Robin', mail: 'support@example.org', to: 'sam@example.com; c@example.org', text: 'Hi', scope: 'internal', reply_to: 7 },
  { msg_id: 9, at: '2026-10-08T10:00:00Z', dir: 'note', who: 'Robin', text: 'Check permissions', scope: 'public' },
  { msg_id: 10, at: '2026-10-08T11:00:00Z', dir: 'event', text: 'Status changed' }
];
const fields = fieldMapOf({
  idField: 'msg_id', timeField: 'at', kindField: 'dir', authorField: 'who', addressField: 'mail', recipientsField: 'to',
  bodyField: 'text', visibilityField: 'scope', attachmentsField: 'files', parentField: 'reply_to'
});
const entries = mapEntries(rows, fields, parseKindMap('{"customer":"in","agent":"outbound"}'));

test('maps every configured column onto the entry', () => {
  expect(entries[0]).toMatchObject({
    id: '7', kind: 'in', author: 'Sam Lee', address: 'sam@example.com', recipients: ['a@example.org', 'b@example.org'],
    body: 'Hello', visibility: 'public', attachments: [{ name: 'a.pdf', url: 'https://example.com/a.pdf' }], parentId: ''
  });
  expect(entries[0].time).toBe(new Date('2026-10-08T09:00:00').getTime());
  expect(entries[1]).toMatchObject({ kind: 'out', visibility: 'internal', recipients: ['sam@example.com', 'c@example.org'], parentId: '7' });
  expect(entries[1].time).toBe(1791450000 * 1000);
  expect(entries[1].row.msg_id).toBe(8);
});

test('notes are always internal and unknown kinds count as received messages', () => {
  expect(entries[2]).toMatchObject({ kind: 'note', visibility: 'internal' });
  expect(entries[3].kind).toBe('event');
  expect(entryKind('something else')).toBe('in');
  expect(entryKind('SYSTEM')).toBe('event');
});

test('empty field settings fall back to the default column names', () => {
  expect(fieldMapOf({ bodyField: ' ' }).bodyField).toBe('body');
  expect(mapEntries([{ body: 'x' }], fieldMapOf({}))[0]).toMatchObject({ id: 'row-0', body: 'x', time: null });
});

test('attachments with an unsafe link are dropped', () => {
  expect(parseAttachments('[{"name":"x","url":"javascript:alert(1)"},{"name":"ok","url":"/files/1"}, "data:text/html,<b>"]')).toEqual([
    { name: 'ok', url: '/files/1' }
  ]);
  expect(parseAttachments('not json')).toEqual([]);
  expect(parseRecipients(null)).toEqual([]);
});

test('internal entries are hidden for a listed role, whatever the ROLE_ prefix or case', () => {
  expect(hidesInternal('customer, guest', ['ROLE_CUSTOMER'])).toBe(true);
  expect(hidesInternal('ROLE_GUEST', ['guest'])).toBe(true);
  expect(hidesInternal('CUSTOMER', ['ADMIN', 'USER'])).toBe(false);
  expect(hidesInternal('', ['CUSTOMER'])).toBe(false);
  expect(visibleEntries(entries, true).map(e => e.id)).toEqual(['7', '10']);
  expect(visibleEntries(entries, false)).toHaveLength(4);
});

test('filters, order and initials', () => {
  expect(entries.filter(e => matchesFilter(e, 'messages')).map(e => e.id)).toEqual(['7', '8']);
  expect(entries.filter(e => matchesFilter(e, 'notes')).map(e => e.id)).toEqual(['9']);
  expect(sortEntries(entries, 'asc').map(e => e.id)).toEqual(['7', '8', '9', '10']);
  expect(sortEntries([...entries, { ...entries[0], id: 'x', time: null }], 'desc').map(e => e.id)).toEqual(['x', '10', '9', '8', '7']);
  expect(initials('Sam Lee')).toBe('SL');
  expect(initials('', 'robin.diaz@example.org')).toBe('RD');
});
