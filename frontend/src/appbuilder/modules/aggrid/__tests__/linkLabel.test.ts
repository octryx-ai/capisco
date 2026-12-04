import { rowLinkLabel } from '../../../utils/linkLabel';
const t = ((key: string) => (key === 'openTicket' ? 'Open ticket' : key)) as any;
const uuid = '00000000-0000-4000-8000-000000000002';
it('uses the exact readable reference without modifying its source row or technical key', () => {
  const row = { ticket_ref: uuid, ticket_number: 'DEMO-1-000000001', customer_reference: '000004321' };
  expect(rowLinkLabel({ labelField: 'ticket_number' }, row, uuid, t)).toBe('DEMO-1-000000001');
  expect(rowLinkLabel({ labelField: 'customer_reference' }, row, uuid, t)).toBe('000004321');
  expect(row.ticket_ref).toBe(uuid);
});
it.each([undefined, null, '', '  ', {}, [], false, Infinity, Number.MAX_SAFE_INTEGER + 1])(
  'never falls back to the UUID when an explicit display value is unavailable: %s',
  value => {
    expect(rowLinkLabel({ labelField: 'ticket_number', label: 't:openTicket' }, { ticket_number: value }, uuid, t)).toBe('Open ticket');
    expect(rowLinkLabel({ labelField: 'ticket_number' }, { ticket_number: value }, uuid, t)).toBe('—');
  }
);
it('retains existing formatted dates and configured static labels without a display field', () => {
  expect(rowLinkLabel({}, {}, '2026-10-19 02:48', t)).toBe('2026-10-19 02:48');
  expect(rowLinkLabel({ label: 't:openTicket' }, {}, uuid, t)).toBe('Open ticket');
  expect(rowLinkLabel({ labelField: 'toString' }, Object.create({ toString: 'inherited' }), uuid, t)).toBe('—');
});
