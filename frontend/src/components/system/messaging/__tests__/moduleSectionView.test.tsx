import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ModuleSectionView } from '../ModuleSectionView';
import type { ModuleSection } from '../moduleSectionModel';

const { t, api, confirm } = vi.hoisted(() => ({
  t: (key: string, options?: { defaultValue?: string; [k: string]: unknown }) => {
    let text = options?.defaultValue ?? key;
    Object.entries(options || {}).forEach(([k, v]) => { text = text.replace(`{{${k}}}`, String(v)); });
    return text;
  },
  api: vi.fn(),
  confirm: vi.fn()
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t }) }));
vi.mock('../useMessagingApi', () => ({ useMessagingApi: () => api }));
vi.mock('../../../../context/ConfirmContext', () => ({ useConfirm: () => confirm }));
afterEach(cleanup);

const section: ModuleSection = {
  id: 'mail.oauth-connections', group: 'Mail', label: 'OAuth connections', description: 'Sign-in for mailboxes',
  audience: 'ADMIN',
  fields: [
    { name: 'name', label: 'Name', type: 'TEXT', required: true, options: [] },
    { name: 'clientSecret', label: 'Client secret', type: 'SECRET', required: false, options: [] }
  ],
  columns: [{ key: 'name', label: 'Name' }, { key: 'status', label: 'Status' }],
  actions: [
    { id: 'connect', label: 'Connect', row: true, inputs: [] },
    { id: 'preview', label: 'Preview', row: true, inputs: [{ name: 'to', label: 'To', type: 'TEXT', required: true, options: [] }] }
  ]
};
const rows = [{ id: 'oauth-1', cells: { name: 'Support box', status: 'not connected' }, values: { name: 'Support box' },
  actions: ['connect', 'preview'] }];

beforeEach(() => {
  api.mockReset();
  confirm.mockReset();
  api.mockImplementation((path: string, init?: RequestInit) => {
    if (path.endsWith('/rows')) return Promise.resolve(rows);
    if (path.endsWith('/actions/connect')) return Promise.resolve({ ok: true, redirectUrl: 'https://login.example.test/authorize', details: [] });
    if (path.endsWith('/actions/preview')) {
      return Promise.resolve({ ok: true, preview: `Hello ${JSON.parse(String(init?.body)).input.to}`, details: ['Without a value: user.email'] });
    }
    return Promise.resolve({ id: 'oauth-2' });
  });
});

it('lists the rows with the module columns and buttons', async () => {
  render(<ModuleSectionView section={section} />);
  expect(await screen.findByText('Support box')).toBeInTheDocument();
  expect(screen.getByText('not connected')).toBeInTheDocument();
  expect(screen.getByText('Connect')).toBeInTheDocument();
  expect(screen.getByText('Sign-in for mailboxes')).toBeInTheDocument();
});

it('refuses a plain secret and saves a variable reference', async () => {
  render(<ModuleSectionView section={section} />);
  await screen.findByText('Support box');
  fireEvent.click(screen.getByText('New'));
  fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Second box' } });
  fireEvent.change(screen.getByLabelText(/^Client secret/), { target: { value: 'plain' } });
  fireEvent.click(screen.getByText('Save'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Client secret must be a variable reference');
  fireEvent.change(screen.getByLabelText(/^Client secret/), { target: { value: '${OAUTH_SECRET}' } });
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/module-sections/mail.oauth-connections/records',
    { method: 'POST', body: JSON.stringify({ values: { name: 'Second box', clientSecret: '${OAUTH_SECRET}' } }) }));
});

it('Connect sends the browser to the provider; a button with inputs asks first and shows the preview', async () => {
  const assign = vi.fn();
  Object.defineProperty(window, 'location', { value: { ...window.location, assign, origin: 'http://localhost:3000' }, writable: true });
  render(<ModuleSectionView section={section} />);
  await screen.findByText('Support box');
  fireEvent.click(screen.getByText('Connect'));
  await waitFor(() => expect(assign).toHaveBeenCalledWith('https://login.example.test/authorize'));
  const call = api.mock.calls.find(c => String(c[0]).endsWith('/actions/connect'));
  expect(JSON.parse(String(call?.[1]?.body))).toEqual({ recordId: 'oauth-1', input: {}, origin: 'http://localhost:3000' });

  fireEvent.click(screen.getByText('Preview'));
  fireEvent.change(screen.getByLabelText(/^To/), { target: { value: 'Ann' } });
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Preview' })).getByRole('button', { name: 'Preview' }));
  expect((await screen.findByText('Hello Ann')).tagName).toBe('PRE');
  expect(screen.getByText('Without a value: user.email')).toBeInTheDocument();
});
