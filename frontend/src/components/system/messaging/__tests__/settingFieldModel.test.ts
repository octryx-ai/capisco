import { describe, expect, it } from 'vitest';
import { filledValues, formProblem, initialValues } from '../settingFieldModel';
import type { SettingField } from '../settingFieldModel';
import { decisionsFor } from '../OutboxPanel';

const fields: SettingField[] = [
  { name: 'host', label: 'Host', type: 'TEXT', required: true, options: [] },
  { name: 'port', label: 'Port', type: 'NUMBER', required: false, options: [], defaultValue: '993' },
  { name: 'password', label: 'Password', type: 'SECRET', required: true, options: [] },
  { name: 'folder', label: 'Folder', type: 'SELECT', required: true, options: ['INBOX', 'Archive'], defaultValue: 'INBOX' }
];

describe('module form fields', () => {
  it('starts from stored values over defaults and drops undeclared ones', () => {
    expect(initialValues(fields, { host: 'mail.example.test', other: 'x' })).toEqual({
      host: 'mail.example.test', port: '993', password: '', folder: 'INBOX'
    });
  });

  it('asks for required fields, refuses a secret value and checks numbers', () => {
    expect(formProblem(fields, { host: '', password: '${P}' })).toEqual({ field: 'host', reason: 'required' });
    expect(formProblem(fields, { host: 'h', password: 'plain secret' })).toEqual({ field: 'password', reason: 'secret' });
    expect(formProblem(fields, { host: 'h', password: '${MAIL_PASSWORD}', port: 'abc' })).toEqual({ field: 'port', reason: 'number' });
    expect(formProblem(fields, { host: 'h', password: '${MAIL_PASSWORD}', port: '${PORT}' })).toBeNull();
  });

  it('sends only filled values, trimmed', () => {
    expect(filledValues({ host: ' h ', port: '', password: '${P}' })).toEqual({ host: 'h', password: '${P}' });
  });
});

describe('outbox decisions', () => {
  it('offers resend and mark as sent only where the outcome is open', () => {
    expect(decisionsFor('UNCERTAIN')).toEqual(['RESEND', 'MARK_SENT', 'CANCEL']);
    expect(decisionsFor('FAILED')).toEqual(['RESEND', 'CANCEL']);
    expect(decisionsFor('PENDING')).toEqual(['CANCEL']);
    expect(decisionsFor('SENT')).toEqual([]);
  });
});
