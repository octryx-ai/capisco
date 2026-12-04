import { expect, it } from 'vitest';
import { workflowFormContext, workflowFormSchemaValid, initialFormValues } from '../workflowFormContext';
import type { FormSchema } from '../types';
const schema: FormSchema = {
  context: {
    queryName: 'work',
    keyFields: ['ticket_id', 'tenant_id', 'fingerprint'],
    revisionField: 'revision',
    matchParams: { ticket_id: 'ticketId', tenant_id: 'tenantId' }
  },
  fields: [
    { id: 'ticket', label: 'Ticket', type: 'hidden', contextField: 'ticket_id' },
    { id: 'note', label: 'Note', type: 'textarea', required: true },
    { id: 'command', label: 'Command', type: 'hidden', generated: 'commandId' }
  ]
};
const row = { ticket_id: 'A', tenant_id: 57, fingerprint: 'a'.repeat(64), revision: 0 };
const query = { data: [row], exists: true, loading: false, error: null, truncated: false };
const params = { ticketId: 'A', tenantId: '57' };
it('accepts initial revision zero and fences tenant, identity, source and revision', () => {
  const initial = workflowFormContext(schema, query, params);
  expect(initial.ready).toBe(true);
  for (const change of [{ ticket_id: 'B' }, { tenant_id: 58 }, { fingerprint: 'b'.repeat(64) }, { revision: 1 }])
    expect(
      workflowFormContext(
        schema,
        { ...query, data: [{ ...row, ...change }] },
        { ...params, ...('ticket_id' in change ? { ticketId: 'B' } : {}), ...('tenant_id' in change ? { tenantId: '58' } : {}) }
      ).key
    ).not.toBe(initial.key);
});
it.each([
  { loading: true },
  { error: 'denied' },
  { exists: false },
  { truncated: true },
  { data: [] },
  { data: [row, row] },
  { data: [{ ...row, revision: -1 }] },
  { data: [{ ...row, revision: '0' }] },
  { data: [{ ...row, fingerprint: '' }] }
])('refuses incomplete context %j', change => {
  expect(workflowFormContext(schema, { ...query, ...change }, params).ready).toBe(false);
});
it('refuses stale membership and missing parameter values', () => {
  for (const value of [{ ticketId: 'B', tenantId: '57' }, { ticketId: 'A', tenantId: '58' }, { ticketId: 'A' }])
    expect(workflowFormContext(schema, query, value).ready).toBe(false);
});
it('never takes bound context values from a legacy mutable prefill', () => {
  expect(initialFormValues(schema, row, { ticket: 'foreign', note: 'old note', command: 'foreign' })).toEqual({ ticket: 'A' });
  expect(initialFormValues({ fields: schema.fields.filter(f => !f.contextField && !f.generated) }, null, { note: 'legacy' })).toEqual({ note: 'legacy' });
});
it('rejects command generators on visible fields, duplicate IDs and unsupported datetime contracts', () => {
  expect(workflowFormSchemaValid(schema)).toBe(true);
  for (const fields of [
    [{ id: 'x', label: 'X', type: 'text', generated: 'commandId' }],
    [{ id: 'x', label: 'X', type: 'hidden', generated: 'commandId', defaultValue: 'fixed' }],
    [{ id: 'x', label: 'X', type: 'text', contextField: 'ticket_id' }],
    [{ id: 'x', label: 'X', type: 'date', datetimeValue: 'iso-utc' }],
    [schema.fields[0], schema.fields[0]],
    [{ id: 'x', label: 'X', type: 'datetime', timeZone: 'Europe/Paris' }],
    [{ id: 'x', label: 'X', type: 'datetime', datetimeValue: 'iso-utc', timeZone: 'Not/AZone' }]
  ])
    expect(workflowFormSchemaValid({ fields } as any)).toBe(false);
  expect(workflowFormSchemaValid({ fields: [{ id: 'x', label: 'X', type: 'datetime', datetimeValue: 'iso-utc', timeZone: 'Europe/Paris' }] } as any)).toBe(
    true
  );
});

it('query-backed choices require a complete result with matching ticket and tenant', async () => {
  const { workflowFormOptions } = await import('../workflowFormContext');
  const field: any = {
    id: 'assignee',
    label: 'Assignee',
    type: 'select',
    optionsQuery: 'recipients',
    optionsContextMatch: { ticket_id: 'ticket_id', tenant_id: 'tenant_id' }
  };
  const good = { data: [{ value: 'agent', label: 'Agent', ticket_id: 'A', tenant_id: '57' }], loading: false, error: null, truncated: false };
  expect(workflowFormOptions(field, { recipients: good }, row)).toEqual({ ready: true, options: [{ value: 'agent', label: 'Agent' }] });
  for (const change of [
    { loading: true },
    { error: 'denied' },
    { truncated: true },
    { data: [...good.data, ...good.data] },
    { data: [{ ...good.data[0], tenant_id: '58' }] },
    { data: [{ ...good.data[0], ticket_id: 'B' }] },
    { data: [{ value: '', label: 'Invalid' }] }
  ])
    expect(workflowFormOptions(field, { recipients: { ...good, ...change } }, row).ready).toBe(false);
  expect(workflowFormOptions(field, {}, row).ready).toBe(false);
});

it('workbasket contexts require one matching row owned by the configured table on this page', () => {
  const s: FormSchema = {
    ...schema,
    context: { ...schema.context!, matchParams: {}, selection: { owner: 'ticket-grid', matchFields: { ticket_id: 'ticket_ref', tenant_id: 'tenantid' } } }
  };
  const selection = { rows: [{ ticket_ref: 'A', tenantid: 57 }], owner: 'ticket-grid', pageId: '78', currentPageId: '78' };
  expect(workflowFormContext(s, query, {}, selection).ready).toBe(true);
  for (const patch of [
    { rows: [] },
    { rows: [selection.rows[0], { ticket_ref: 'B', tenantid: 57 }] },
    { owner: 'other-grid' },
    { pageId: '90' },
    { rows: [{ ticket_ref: 'B', tenantid: 57 }] },
    { rows: [{ ticket_ref: 'A', tenantid: 58 }] }
  ])
    expect(workflowFormContext(s, query, {}, { ...selection, ...patch }).ready).toBe(false);
});

it('uses server-declared status choices from the complete context and rejects duplicates or absent arrays', async () => {
  const { workflowFormOptions } = await import('../workflowFormContext');
  const field: any = { id: 'status', label: 'Status', type: 'select', optionsContextField: 'allowed_statuses' };
  expect(workflowFormOptions(field, {}, { ...row, allowed_statuses: [{ value: 'IN_PROGRESS', label: 't:ticketWork.status.IN_PROGRESS' }] })).toEqual({
    ready: true,
    options: [{ value: 'IN_PROGRESS', label: 't:ticketWork.status.IN_PROGRESS' }]
  });
  expect(workflowFormOptions(field, {}, row).ready).toBe(false);
  expect(
    workflowFormOptions(
      field,
      {},
      {
        ...row,
        allowed_statuses: [
          { value: 'NEW', label: 'New' },
          { value: 'NEW', label: 'New' }
        ]
      }
    ).ready
  ).toBe(false);
});
