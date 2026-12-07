import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { InboundAccountForm } from '../InboundAccountForm';

const { t } = vi.hoisted(() => ({
  t: (key: string, options?: { defaultValue?: string; [k: string]: unknown }) => {
    let text = options?.defaultValue ?? key;
    Object.entries(options || {}).forEach(([k, v]) => { text = text.replace(`{{${k}}}`, String(v)); });
    return text;
  }
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t }) }));
afterEach(cleanup);

const adapters = [{
  type: 'scripted', label: 'Scripted inbox', pollSeconds: 60,
  settings: [
    { name: 'host', label: 'Host', type: 'TEXT' as const, required: true, options: [] },
    { name: 'password', label: 'Password', type: 'SECRET' as const, required: true, options: [] }
  ]
}];

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(new RegExp(`^${label}`)), { target: { value } });

it('renders the form the module declares and saves only references for secrets', async () => {
  const onSave = vi.fn(() => Promise.resolve());
  render(<InboundAccountForm adapters={adapters} workspaces={[{ id: 3, name: 'Support' }]} tenants={[]}
                             account={null} onSave={onSave} onCancel={vi.fn()} />);
  fill('Name', 'Support inbox');
  fill('Host', 'mail.example.test');
  fill('Password', 'hunter2');
  fireEvent.click(screen.getByText('Save'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Password must be a variable reference');
  expect(onSave).not.toHaveBeenCalled();

  fill('Password', '${MAIL_PASSWORD}');
  fireEvent.change(screen.getByLabelText(/^Workspace/), { target: { value: '3' } });
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(onSave).toHaveBeenCalledWith({
    adapterType: 'scripted', name: 'Support inbox', workspaceId: 3, tenantId: null, enabled: false,
    settings: { host: 'mail.example.test', password: '${MAIL_PASSWORD}' }
  }));
});
