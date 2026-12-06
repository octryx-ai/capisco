/** Editor sample rows in the default column names, so a new widget shows every entry kind before it has a query. */
export const conversationSampleRows = [
  {
    id: 's1',
    created_at: '2026-10-08T07:14:00Z',
    kind: 'in',
    author: 'Sam Lee',
    author_address: 'sam.lee@example.com',
    recipients: 'support@example.org',
    subject: 'Cannot open the shared report',
    body: 'Hello,\n\nsince this morning the shared report shows an empty page for me. Could you have a look?\n\nThanks, Sam',
    visibility: 'public',
    attachments: '[{"name":"screenshot.png","url":"https://example.com/files/screenshot.png"}]'
  },
  { id: 's2', created_at: '2026-10-08T07:30:00Z', kind: 'event', author: 'Robin Diaz', subject: 'Status changed from New to In progress' },
  {
    id: 's3',
    created_at: '2026-10-08T07:41:00Z',
    kind: 'note',
    author: 'Robin Diaz',
    author_address: 'robin.diaz@example.org',
    body: 'The report permissions were reset by last night\'s import. Restoring the **viewer** group.'
  },
  {
    id: 's4',
    created_at: '2026-10-08T08:05:00Z',
    kind: 'out',
    author: 'Robin Diaz',
    author_address: 'support@example.org',
    recipients: 'sam.lee@example.com, team.lead@example.com, reports@example.com',
    subject: 'Re: Cannot open the shared report',
    body: 'Hi Sam,\n\naccess is restored, please reload the page.\n\nOn 8 Oct, Sam Lee wrote:\n> since this morning the shared report shows an empty page for me.',
    parent_id: 's1'
  },
  {
    id: 's5',
    created_at: '2026-10-09T09:12:00Z',
    kind: 'in',
    author: 'Sam Lee',
    author_address: 'sam.lee@example.com',
    recipients: 'support@example.org',
    subject: 'Re: Cannot open the shared report',
    body: 'Works again, thank you!',
    parent_id: 's4'
  }
];
